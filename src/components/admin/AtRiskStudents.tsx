import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertTriangle, Search, StickyNote, User, Settings, LogIn, Video, FileText, Calendar, ArrowUpDown, ChevronDown, CheckCircle, Users } from 'lucide-react';
import { useAtRiskRules, AtRiskRules } from '@/hooks/useAtRiskRules';
import { useAtRiskStudents, AtRiskReason, AtRiskStudent } from '@/hooks/useAtRiskStudents';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Label } from '@/components/ui/label';

const reasonIcons: Record<AtRiskReason, React.ReactNode> = {
  no_login: <LogIn className="h-3.5 w-3.5" />,
  stuck_recording: <Video className="h-3.5 w-3.5" />,
  stuck_assignment: <FileText className="h-3.5 w-3.5" />,
  missed_sessions: <Calendar className="h-3.5 w-3.5" />,
};

const reasonColors: Record<AtRiskReason, string> = {
  no_login: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-300',
  stuck_recording: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300',
  stuck_assignment: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-300',
  missed_sessions: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300',
};

function AtRiskRulesConfig({ rules, configured, onSave }: { rules: AtRiskRules; configured: boolean; onSave: (r: AtRiskRules) => Promise<boolean> }) {
  const [draft, setDraft] = useState<AtRiskRules>(rules);

  useEffect(() => {
    setDraft(rules);
  }, [rules]);
  const [saving, setSaving] = useState(false);
  const [isOpen, setIsOpen] = useState(!configured);
  const { toast } = useToast();

  const handleSave = async () => {
    setSaving(true);
    const ok = await onSave(draft);
    setSaving(false);
    if (ok) {
      toast({ title: 'Rules saved', description: 'At-risk detection rules have been updated.' });
      setIsOpen(false);
    } else {
      toast({ title: 'Error', description: 'Failed to save rules.', variant: 'destructive' });
    }
  };

  const rulesSummary = [
    { icon: <LogIn className="h-3.5 w-3.5" />, label: 'No Login', value: rules.no_login_days, unit: 'days' },
    { icon: <Video className="h-3.5 w-3.5" />, label: 'Stuck Recording', value: rules.stuck_recording_days, unit: 'days' },
    { icon: <FileText className="h-3.5 w-3.5" />, label: 'Stuck Assignment', value: rules.stuck_assignment_days, unit: 'days' },
    { icon: <Calendar className="h-3.5 w-3.5" />, label: 'Missed Sessions', value: rules.missed_sessions_count, unit: '' },
  ].filter(r => r.value > 0);

  return (
    <Card>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader className="cursor-pointer">
          <CollapsibleTrigger asChild>
            <div className="flex items-center justify-between w-full">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Settings className="h-5 w-5" />
                Detection Rules
              </CardTitle>
              <div className="flex items-center gap-3">
                {!isOpen && configured && rulesSummary.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {rulesSummary.map((r, i) => (
                      <Badge key={i} variant="outline" className="gap-1 text-xs">
                        {r.icon}
                        {r.label}: {r.value}{r.unit ? ` ${r.unit}` : ''}
                      </Badge>
                    ))}
                  </div>
                )}
                <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </div>
            </div>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <LogIn className="h-4 w-4 text-orange-600" />
                  No Login (days)
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.no_login_days}
                  onChange={(e) => setDraft(d => ({ ...d, no_login_days: parseInt(e.target.value) || 0 }))}
                  placeholder="e.g. 7"
                />
                <p className="text-xs text-muted-foreground">Flag if no login for this many days</p>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <Video className="h-4 w-4 text-blue-600" />
                  Stuck Recording (days)
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.stuck_recording_days}
                  onChange={(e) => setDraft(d => ({ ...d, stuck_recording_days: parseInt(e.target.value) || 0 }))}
                  placeholder="e.g. 5"
                />
                <p className="text-xs text-muted-foreground">No new recording watched</p>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <FileText className="h-4 w-4 text-purple-600" />
                  Stuck Assignment (days)
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.stuck_assignment_days}
                  onChange={(e) => setDraft(d => ({ ...d, stuck_assignment_days: parseInt(e.target.value) || 0 }))}
                  placeholder="e.g. 5"
                />
                <p className="text-xs text-muted-foreground">No assignment submitted</p>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <Calendar className="h-4 w-4 text-red-600" />
                  Missed Sessions (count)
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.missed_sessions_count}
                  onChange={(e) => setDraft(d => ({ ...d, missed_sessions_count: parseInt(e.target.value) || 0 }))}
                  placeholder="e.g. 3"
                />
                <p className="text-xs text-muted-foreground">Recent sessions missed</p>
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <Button onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : 'Save Rules'}
              </Button>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

interface PastNote {
  id: string;
  note: string;
  created_at: string;
  created_by_name: string;
}

function AddNoteDialog({ studentId, studentName, onNoteSaved }: { studentId: string; studentName: string; onNoteSaved: () => void }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [pastNotes, setPastNotes] = useState<PastNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  useEffect(() => {
    if (open && studentId) fetchPastNotes();
  }, [open, studentId]);

  const fetchPastNotes = async () => {
    setLoadingNotes(true);
    try {
      const { data } = await supabase
        .from('user_activity_logs')
        .select('id, metadata, occurred_at')
        .eq('user_id', studentId)
        .eq('activity_type', 'admin_note')
        .like('metadata->>note', '%[At-Risk Note]%')
        .order('occurred_at', { ascending: false })
        .limit(20);

      if (!data?.length) { setPastNotes([]); setLoadingNotes(false); return; }

      const creatorIds = [...new Set((data || []).map(d => (d.metadata as any)?.created_by).filter(Boolean))];
      let creatorMap: Record<string, string> = {};
      if (creatorIds.length) {
        const { data: creators } = await supabase.from('users').select('id, full_name').in('id', creatorIds);
        creatorMap = Object.fromEntries((creators || []).map(c => [c.id, c.full_name]));
      }

      setPastNotes(data.map(d => {
        const meta = d.metadata as any;
        return {
          id: d.id,
          note: meta?.note || '',
          created_at: d.occurred_at,
          created_by_name: creatorMap[meta?.created_by] || 'System',
        };
      }));
    } catch { setPastNotes([]); }
    finally { setLoadingNotes(false); }
  };

  const handleSave = async () => {
    if (!note.trim() || !user?.id) return;
    setSaving(true);
    try {
      await supabase.from('user_activity_logs').insert({
        user_id: studentId,
        activity_type: 'admin_note',
        occurred_at: new Date().toISOString(),
        metadata: { note: `[At-Risk Note] ${note.trim()}`, created_by: user.id },
      });
      toast({ title: 'Note added', description: `Note saved for ${studentName}` });
      setNote('');
      fetchPastNotes();
      onNoteSaved();
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to save note', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <StickyNote className="h-3.5 w-3.5" />
          Note
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Recovery Notes — {studentName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          {/* Add new note */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Add Note</Label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What action was taken to help this student? e.g., Called student, sent WhatsApp reminder..."
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={handleSave} disabled={saving || !note.trim()}>
                {saving ? 'Saving...' : 'Save Note'}
              </Button>
            </div>
          </div>

          {/* Past notes */}
          {loadingNotes ? (
            <p className="text-sm text-muted-foreground text-center py-4">Loading notes...</p>
          ) : pastNotes.length > 0 ? (
            <div className="space-y-2">
              <Label className="text-sm font-medium">Past Notes</Label>
              <div className="max-h-[250px] overflow-y-auto space-y-2 pr-1">
                {pastNotes.map(n => (
                  <div key={n.id} className="rounded-lg border p-3 space-y-1 bg-muted/30">
                    <p className="text-sm whitespace-pre-wrap">{n.note}</p>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{n.created_by_name}</span>
                      <span>{new Date(n.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-2">No previous notes for this student.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StudentTable({ 
  students, 
  search, 
  loading, 
  emptyMessage, 
  showActions = false, 
  onRefetch,
  severityFilter,
  sortOrder,
}: {
  students: AtRiskStudent[];
  search: string;
  loading: boolean;
  emptyMessage: string;
  showActions?: boolean;
  onRefetch: () => void;
  severityFilter: 'all' | 'critical' | 'warning';
  sortOrder: 'newest' | 'oldest';
}) {
  const filtered = students
    .filter(s => {
      const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.email.toLowerCase().includes(search.toLowerCase()) ||
        (s.batch_name && s.batch_name.toLowerCase().includes(search.toLowerCase()));
      const matchesSeverity = severityFilter === 'all' || s.severity === severityFilter;
      return matchesSearch && matchesSeverity;
    })
    .sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
      if (sortOrder === 'oldest') return a.reasons.length - b.reasons.length;
      return b.reasons.length - a.reasons.length;
    });

  if (loading) {
    return <div className="text-center py-12 text-muted-foreground">Loading...</div>;
  }

  if (filtered.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">{search ? 'No students match your search.' : emptyMessage}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Batch</TableHead>
              <TableHead>Issues</TableHead>
              <TableHead>Severity</TableHead>
              {students[0]?.resolved_at && <TableHead>Flagged On</TableHead>}
              {showActions && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((student) => (
              <TableRow key={student.user_id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                      <User className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <div className="font-medium">{student.name}</div>
                      <div className="text-xs text-muted-foreground">{student.email}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  {student.batch_name ? (
                    <Badge variant="outline">{student.batch_name}</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {student.reasons.map((r, i) => (
                      <Badge key={i} variant="outline" className={`gap-1 ${reasonColors[r.type]}`}>
                        {reasonIcons[r.type]}
                        <span className="text-xs">{r.detail}</span>
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={student.severity === 'critical' ? 'destructive' : 'secondary'}>
                    {student.severity === 'critical' ? '🔴 Critical' : '🟡 Warning'}
                  </Badge>
                </TableCell>
                {student.resolved_at && (
                  <TableCell>
                    <span className="text-xs text-muted-foreground">
                      {new Date(student.resolved_at).toLocaleDateString()}
                    </span>
                  </TableCell>
                )}
                {showActions && (
                  <TableCell className="text-right">
                    <AddNoteDialog
                      studentId={student.user_id}
                      studentName={student.name}
                      onNoteSaved={onRefetch}
                    />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export function AtRiskStudents() {
  const { rules, configured, loading: rulesLoading, saveRules } = useAtRiskRules();
  const { students, resolvedByTeam, resolvedByStudent, loading: studentsLoading, refetch } = useAtRiskStudents(rules, configured);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning'>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [activeTab, setActiveTab] = useState('pending');

  const criticalCount = students.filter(s => s.severity === 'critical').length;
  const warningCount = students.filter(s => s.severity === 'warning').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <AlertTriangle className="h-8 w-8 text-amber-500" />
          At-Risk Students
        </h1>
        <p className="text-muted-foreground mt-1">
          Students flagged based on configurable detection rules. Records auto-clear when the student resolves the issue.
        </p>
      </div>

      <AtRiskRulesConfig rules={rules} configured={configured} onSave={saveRules} />

      {!configured && !rulesLoading && (
        <Card className="border-dashed border-2 border-amber-300 bg-amber-50 dark:bg-amber-950/20">
          <CardContent className="py-8 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto mb-3" />
            <h3 className="text-lg font-semibold mb-1">No Rules Configured</h3>
            <p className="text-muted-foreground text-sm">
              Set at least one rule above (value greater than 0) to start detecting at-risk students.
            </p>
          </CardContent>
        </Card>
      )}

      {configured && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-l-4 border-l-amber-500">
              <CardContent className="py-4">
                <div className="text-2xl font-bold">{students.length}</div>
                <p className="text-sm text-muted-foreground">Total Flagged</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-destructive">
              <CardContent className="py-4">
                <div className="text-2xl font-bold text-destructive">{criticalCount}</div>
                <p className="text-sm text-muted-foreground">Critical (2+ issues)</p>
              </CardContent>
            </Card>
            <Card className="border-l-4 border-l-yellow-500">
              <CardContent className="py-4">
                <div className="text-2xl font-bold text-yellow-600">{warningCount}</div>
                <p className="text-sm text-muted-foreground">Warning (1 issue)</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, email, or batch..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={severityFilter} onValueChange={(v) => setSeverityFilter(v as any)}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severity</SelectItem>
                <SelectItem value="critical">🔴 Critical</SelectItem>
                <SelectItem value="warning">🟡 Warning</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sortOrder} onValueChange={(v) => setSortOrder(v as any)}>
              <SelectTrigger className="w-[180px]">
                <ArrowUpDown className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Most Issues First</SelectItem>
                <SelectItem value="oldest">Fewest Issues First</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pending" className="gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                Pending
                {students.length > 0 && (
                  <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-xs">{students.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="resolved-team" className="gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Resolved by Team
                {resolvedByTeam.length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{resolvedByTeam.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="resolved-student" className="gap-1.5">
                <CheckCircle className="h-3.5 w-3.5" />
                Resolved by Student
                {resolvedByStudent.length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{resolvedByStudent.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-4">
              <StudentTable
                students={students}
                search={search}
                loading={studentsLoading}
                emptyMessage="🎉 No at-risk students detected! All students are progressing well."
                showActions
                onRefetch={refetch}
                severityFilter={severityFilter}
                sortOrder={sortOrder}
              />
            </TabsContent>

            <TabsContent value="resolved-team" className="mt-4">
              <StudentTable
                students={resolvedByTeam}
                search={search}
                loading={studentsLoading}
                emptyMessage="No students resolved by team intervention yet."
                onRefetch={refetch}
                severityFilter={severityFilter}
                sortOrder={sortOrder}
              />
            </TabsContent>

            <TabsContent value="resolved-student" className="mt-4">
              <StudentTable
                students={resolvedByStudent}
                search={search}
                loading={studentsLoading}
                emptyMessage="No students self-resolved yet."
                onRefetch={refetch}
                severityFilter={severityFilter}
                sortOrder={sortOrder}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
