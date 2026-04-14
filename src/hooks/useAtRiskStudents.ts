import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AtRiskRules } from './useAtRiskRules';
import { safeLogger } from '@/lib/safe-logger';

export type AtRiskReason = 
  | 'no_login'
  | 'stuck_recording'
  | 'stuck_assignment'
  | 'missed_sessions';

export interface AtRiskStudent {
  user_id: string;
  student_id: string;
  name: string;
  email: string;
  batch_name?: string;
  reasons: {
    type: AtRiskReason;
    label: string;
    detail: string;
  }[];
  severity: 'warning' | 'critical'; // 1 reason = warning, 2+ = critical
}

export const useAtRiskStudents = (rules: AtRiskRules, configured: boolean) => {
  const [students, setStudents] = useState<AtRiskStudent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (configured) {
      fetchAtRiskStudents();
    } else {
      setStudents([]);
      setLoading(false);
    }
  }, [rules, configured]);

  const fetchAtRiskStudents = async () => {
    setLoading(true);
    try {
      // 1. Get all active, non-suspended students
      const { data: allStudents, error: studErr } = await supabase
        .from('students')
        .select('id, user_id, name, email, batch_id')
        .eq('status', 'active');

      if (studErr) throw studErr;
      if (!allStudents?.length) { setStudents([]); return; }

      // Get user records for last_sign_in and suspension status
      const userIds = allStudents.map(s => s.user_id);
      const { data: usersData } = await supabase
        .from('users')
        .select('id, last_sign_in_at, status')
        .in('id', userIds);

      const usersMap = new Map((usersData || []).map(u => [u.id, u]));

      // Filter out suspended students
      const activeStudents = allStudents.filter(s => {
        const u = usersMap.get(s.user_id);
        return u && u.status !== 'suspended';
      });

      if (!activeStudents.length) { setStudents([]); return; }

      // Get batch names
      const batchIds = [...new Set(activeStudents.map(s => s.batch_id).filter(Boolean))];
      let batchMap = new Map<string, string>();
      if (batchIds.length) {
        const { data: batches } = await supabase
          .from('batches')
          .select('id, name')
          .in('id', batchIds.map(String));
        batchMap = new Map((batches || []).map(b => [String(b.id), b.name]));
      }

      const now = new Date();
      const flaggedStudents: AtRiskStudent[] = [];

      // Process each student
      for (const student of activeStudents) {
        const reasons: AtRiskStudent['reasons'] = [];
        const user = usersMap.get(student.user_id);

        // Rule 1: No login for X days
        if (rules.no_login_days > 0 && user) {
          const lastLogin = user.last_sign_in_at ? new Date(user.last_sign_in_at) : null;
          if (lastLogin) {
            const daysSinceLogin = Math.floor((now.getTime() - lastLogin.getTime()) / (1000 * 60 * 60 * 24));
            if (daysSinceLogin >= rules.no_login_days) {
              reasons.push({
                type: 'no_login',
                label: 'Inactive Login',
                detail: `Last login ${daysSinceLogin} days ago`,
              });
            }
          } else {
            reasons.push({
              type: 'no_login',
              label: 'Inactive Login',
              detail: 'Never logged in',
            });
          }
        }

        if (reasons.length > 0) {
          flaggedStudents.push({
            user_id: student.user_id,
            student_id: student.id,
            name: student.name || 'Unknown',
            email: student.email || '',
            batch_name: student.batch_id ? batchMap.get(String(student.batch_id)) : undefined,
            reasons,
            severity: reasons.length >= 2 ? 'critical' : 'warning',
          });
        }
      }

      // Rule 2: Stuck on recording for X days (batch query)
      if (rules.stuck_recording_days > 0) {
        const studentIds = activeStudents.map(s => s.user_id);
        const cutoffDate = new Date(now.getTime() - rules.stuck_recording_days * 24 * 60 * 60 * 1000).toISOString();
        
        // Get the most recent recording view per student
        const { data: views } = await supabase
          .from('recording_views')
          .select('user_id, created_at')
          .in('user_id', studentIds)
          .order('created_at', { ascending: false });

        // Group by user_id, get latest view
        const latestViewMap = new Map<string, string>();
        for (const v of (views || [])) {
          if (!latestViewMap.has(v.user_id)) {
            latestViewMap.set(v.user_id, v.created_at);
          }
        }

        for (const student of activeStudents) {
          const lastView = latestViewMap.get(student.user_id);
          const isStuck = !lastView || new Date(lastView) < new Date(cutoffDate);
          
          if (isStuck) {
            const daysSince = lastView 
              ? Math.floor((now.getTime() - new Date(lastView).getTime()) / (1000 * 60 * 60 * 24))
              : null;
            
            const existing = flaggedStudents.find(f => f.user_id === student.user_id);
            const reason = {
              type: 'stuck_recording' as AtRiskReason,
              label: 'Stuck on Recording',
              detail: daysSince !== null ? `No new recording watched in ${daysSince} days` : 'No recordings watched yet',
            };

            if (existing) {
              existing.reasons.push(reason);
              existing.severity = existing.reasons.length >= 2 ? 'critical' : 'warning';
            } else {
              flaggedStudents.push({
                user_id: student.user_id,
                student_id: student.id,
                name: student.name || 'Unknown',
                email: student.email || '',
                batch_name: student.batch_id ? batchMap.get(String(student.batch_id)) : undefined,
                reasons: [reason],
                severity: 'warning',
              });
            }
          }
        }
      }

      // Rule 3: Stuck on assignment for X days
      if (rules.stuck_assignment_days > 0) {
        const cutoffDate = new Date(now.getTime() - rules.stuck_assignment_days * 24 * 60 * 60 * 1000).toISOString();
        const studentIds = activeStudents.map(s => s.user_id);

        // Get students with pending assignments (no submission or last submission is old)
        const { data: submissions } = await supabase
          .from('submissions')
          .select('student_id, created_at, status')
          .in('student_id', studentIds)
          .order('created_at', { ascending: false });

        const latestSubmissionMap = new Map<string, string>();
        for (const s of (submissions || [])) {
          if (!latestSubmissionMap.has(s.student_id)) {
            latestSubmissionMap.set(s.student_id, s.created_at);
          }
        }

        // Check which students have assignments but haven't submitted recently
        const { data: assignments } = await supabase
          .from('assignments')
          .select('id')
          .limit(1);

        if (assignments && assignments.length > 0) {
          for (const student of activeStudents) {
            const lastSubmission = latestSubmissionMap.get(student.user_id);
            const isStuck = !lastSubmission || new Date(lastSubmission) < new Date(cutoffDate);

            if (isStuck) {
              const daysSince = lastSubmission
                ? Math.floor((now.getTime() - new Date(lastSubmission).getTime()) / (1000 * 60 * 60 * 24))
                : null;

              const existing = flaggedStudents.find(f => f.user_id === student.user_id);
              const reason = {
                type: 'stuck_assignment' as AtRiskReason,
                label: 'Stuck on Assignment',
                detail: daysSince !== null ? `No assignment submitted in ${daysSince} days` : 'No assignments submitted yet',
              };

              if (existing) {
                existing.reasons.push(reason);
                existing.severity = existing.reasons.length >= 2 ? 'critical' : 'warning';
              } else {
                flaggedStudents.push({
                  user_id: student.user_id,
                  student_id: student.id,
                  name: student.name || 'Unknown',
                  email: student.email || '',
                  batch_name: student.batch_id ? batchMap.get(String(student.batch_id)) : undefined,
                  reasons: [reason],
                  severity: 'warning',
                });
              }
            }
          }
        }
      }

      // Rule 4: Missed X live sessions
      if (rules.missed_sessions_count > 0) {
        // Get recent completed sessions
        const { data: sessions } = await supabase
          .from('live_sessions')
          .select('id, batch_id, batch_ids, status')
          .eq('status', 'completed')
          .order('start_time', { ascending: false })
          .limit(20);

        if (sessions && sessions.length > 0) {
          // Get attendance records
          const sessionIds = sessions.map(s => s.id);
          const { data: attendance } = await supabase
            .from('live_session_attendance')
            .select('session_id, user_id, attended')
            .in('session_id', sessionIds);

          const attendanceMap = new Map<string, Set<string>>();
          for (const a of (attendance || [])) {
            if (a.attended) {
              if (!attendanceMap.has(a.session_id)) {
                attendanceMap.set(a.session_id, new Set());
              }
              attendanceMap.get(a.session_id)!.add(a.user_id);
            }
          }

          for (const student of activeStudents) {
            // Find sessions this student had access to (by batch)
            const studentBatchId = student.batch_id ? String(student.batch_id) : null;
            let accessibleSessions = sessions;

            if (studentBatchId) {
              accessibleSessions = sessions.filter(s => {
                const batchMatch = String(s.batch_id) === studentBatchId;
                let batchIdsMatch = false;
                if (s.batch_ids && Array.isArray(s.batch_ids)) {
                  batchIdsMatch = s.batch_ids.includes(Number(studentBatchId));
                }
                return batchMatch || batchIdsMatch || (!s.batch_id && !s.batch_ids);
              });
            }

            const missedCount = accessibleSessions.filter(s => {
              const attendees = attendanceMap.get(s.id);
              return !attendees || !attendees.has(student.user_id);
            }).length;

            if (missedCount >= rules.missed_sessions_count) {
              const existing = flaggedStudents.find(f => f.user_id === student.user_id);
              const reason = {
                type: 'missed_sessions' as AtRiskReason,
                label: 'Missed Sessions',
                detail: `Missed ${missedCount} recent live sessions`,
              };

              if (existing) {
                existing.reasons.push(reason);
                existing.severity = existing.reasons.length >= 2 ? 'critical' : 'warning';
              } else {
                flaggedStudents.push({
                  user_id: student.user_id,
                  student_id: student.id,
                  name: student.name || 'Unknown',
                  email: student.email || '',
                  batch_name: student.batch_id ? batchMap.get(String(student.batch_id)) : undefined,
                  reasons: [reason],
                  severity: 'warning',
                });
              }
            }
          }
        }
      }

      // Sort: critical first, then by number of reasons
      flaggedStudents.sort((a, b) => {
        if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
        return b.reasons.length - a.reasons.length;
      });

      safeLogger.info('At-risk students detected:', { count: flaggedStudents.length });
      setStudents(flaggedStudents);
    } catch (err) {
      console.error('Error fetching at-risk students:', err);
    } finally {
      setLoading(false);
    }
  };

  return { students, loading, refetch: fetchAtRiskStudents };
};
