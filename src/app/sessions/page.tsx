"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Download,
  FileText,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ManualSessionDialog } from "@/components/timer/SessionDialogs";
import { useStudyStore } from "@/stores/useStudyStore";
import { useFeedback } from "@/components/feedback/FeedbackProvider";
import {
  dateKey,
  formatDuration,
  getStreak,
  getUniqueSubjects,
  sumAllSessions,
  sumMonthSessions,
  sumTodaySessions,
  sumWeekSessions,
} from "@/lib/stats";
import type { StudySession } from "@/types/study";

const PAGE_SIZE = 25;

const escapeHtml = (str: unknown) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function SessionsContent() {
  const searchParams = useSearchParams();
  const feedback = useFeedback();

  const sessions = useStudyStore((s) => s.sessions);
  const tasks = useStudyStore((s) => s.tasks);
  const subjects = useStudyStore((s) => s.subjects);
  const baselineTotal = useStudyStore((s) => s.baselineTotal);
  const userEmail = useStudyStore((s) => s.userEmail);
  const updateSession = useStudyStore((s) => s.updateSession);
  const deleteSession = useStudyStore((s) => s.deleteSession);
  const undoLastDeletedSession = useStudyStore((s) => s.undoLastDeletedSession);
  const importSessionsJson = useStudyStore((s) => s.importSessionsJson);
  const exportBackupJson = useStudyStore((s) => s.exportBackupJson);
  const exportSessionsCsv = useStudyStore((s) => s.exportSessionsCsv);

  const [query, setQuery] = React.useState("");
  const [subjectFilter, setSubjectFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState(() => searchParams.get("date") || "");
  const [durationFilter, setDurationFilter] = React.useState<"all" | "short" | "medium" | "long">("all");
  const [sortBy, setSortBy] = React.useState<"newest" | "oldest" | "longest" | "shortest" | "name">("newest");
  const [visibleLimit, setVisibleLimit] = React.useState(PAGE_SIZE);
  const [manualOpen, setManualOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<StudySession | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editSubject, setEditSubject] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");
  const [editMinutes, setEditMinutes] = React.useState(25);
  const importInputRef = React.useRef<HTMLInputElement>(null);

  const taskMap = React.useMemo(() => {
    const map = new Map<string, string>();
    tasks.forEach((t) => map.set(t.id, t.title));
    return map;
  }, [tasks]);

  const subjectOptions = React.useMemo(
    () => [...new Set([...subjects.map((s) => s.name), ...getUniqueSubjects(sessions)])],
    [subjects, sessions]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorters: Record<typeof sortBy, (a: StudySession, b: StudySession) => number> = {
      newest: (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      oldest: (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
      longest: (a, b) => b.duration - a.duration,
      shortest: (a, b) => a.duration - b.duration,
      name: (a, b) => a.name.localeCompare(b.name),
    };

    return sessions
      .filter((s) => {
        const subj = s.subject.trim() || "Untagged";
        if (subjectFilter !== "all" && subj !== subjectFilter) return false;
        if (dateFilter && dateKey(s.timestamp) !== dateFilter) return false;
        if (durationFilter === "short" && s.duration >= 25 * 60) return false;
        if (durationFilter === "medium" && (s.duration < 25 * 60 || s.duration > 60 * 60)) {
          return false;
        }
        if (durationFilter === "long" && s.duration <= 60 * 60) return false;
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !subj.toLowerCase().includes(q) &&
          !(s.notes || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort(sorters[sortBy]);
  }, [sessions, query, subjectFilter, dateFilter, durationFilter, sortBy]);

  const paged = filtered.slice(0, visibleLimit);

  const handleDelete = async (session: StudySession) => {
    await deleteSession(session);
    feedback.toast({
      type: "info",
      message: `Deleted “${session.name}”.`,
      action: {
        label: "Undo",
        onClick: async () => {
          await undoLastDeletedSession();
        },
      },
    });
  };

  const openEdit = (session: StudySession) => {
    setEditing(session);
    setEditName(session.name);
    setEditSubject(session.subject);
    setEditNotes(session.notes || "");
    setEditMinutes(Math.max(1, Math.round(session.duration / 60)));
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await updateSession(editing, {
      name: editName,
      subject: editSubject,
      notes: editNotes,
      duration: editMinutes * 60,
    });
    setEditing(null);
    feedback.success("Session updated.");
  };

  const handleExportJson = () => {
    const blob = new Blob([exportBackupJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-watch-backup-${dateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const blob = new Blob([exportSessionsCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-sessions-${dateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const win = window.open("", "_blank");
    if (!win) {
      feedback.warning("Allow pop-ups to generate your printable PDF report.");
      return;
    }
    const now = new Date();
    const ordered = [...sessions].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const rows = ordered
      .map(
        (s) =>
          `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.subject || "—")}</td><td>${escapeHtml(
            formatDuration(s.duration)
          )}</td><td>${escapeHtml(new Date(s.timestamp).toLocaleString())}</td></tr>`
      )
      .join("");
    const summary = [
      ["Today", formatDuration(sumTodaySessions(sessions, now))],
      ["This week", formatDuration(sumWeekSessions(sessions, now))],
      ["This month", formatDuration(sumMonthSessions(sessions, now))],
      ["Total", formatDuration(sumAllSessions(sessions) + baselineTotal)],
      ["Streak", `${getStreak(sessions)} day(s)`],
      ["Sessions", String(sessions.length)],
    ]
      .map(([k, v]) => `<div class="stat"><span>${k}</span><strong>${escapeHtml(v)}</strong></div>`)
      .join("");

    win.document.write(`<!doctype html><html><head><meta charset="utf-8" />
      <title>Study Watch Report</title>
      <style>
        * { font-family: system-ui, -apple-system, sans-serif; color: #14191F; }
        body { margin: 32px; }
        h1 { margin: 0 0 4px; font-size: 22px; }
        .muted { color: #5B6670; font-size: 12px; margin-bottom: 20px; }
        .stats { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 24px; }
        .stat { border: 1px solid #d5dbe0; border-radius: 10px; padding: 10px 14px; min-width: 110px; }
        .stat span { display: block; font-size: 11px; color: #5B6670; }
        .stat strong { font-size: 18px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e5e9ec; }
        th { background: #f4f5f2; }
        @media print { body { margin: 12mm; } }
      </style></head><body>
      <h1>Study Watch Report</h1>
      <div class="muted">${escapeHtml(userEmail || "Guest")} · generated ${escapeHtml(
      now.toLocaleString()
    )}</div>
      <div class="stats">${summary}</div>
      <table><thead><tr><th>Session</th><th>Subject</th><th>Duration</th><th>Completed</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4">No sessions yet.</td></tr>'}</tbody></table>
      <script>window.onload = function(){ window.focus(); window.print(); };</script>
      </body></html>`);
    win.document.close();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      feedback.error("Backup files must be smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await importSessionsJson(String(reader.result || ""));
        feedback.success(
          `Imported ${res.added} session(s). ${res.skipped} duplicate(s) skipped.`
        );
      } catch (err) {
        feedback.error((err as Error).message || "Could not import backup file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <WorkspaceShell
      title="Session History"
      subtitle="Review, filter, edit, or export every recorded study block."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="size-3.5" />
            CSV
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportJson}>
            <Download className="size-3.5" />
            JSON
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportPdf}>
            <FileText className="size-3.5" />
            PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => importInputRef.current?.click()}>
            <Upload className="size-3.5" />
            Import
          </Button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <Button size="sm" onClick={() => setManualOpen(true)}>
            <Plus className="size-4" />
            Log manual
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Search & Filters */}
        <div className="glass-panel grid gap-2.5 rounded-2xl p-3.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search session title, subject, or notes…"
              className="pl-8 text-xs"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
            className="h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
          >
            <option value="all">All subjects</option>
            {subjectOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="Untagged">Untagged</option>
          </select>

          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by date"
            className="text-xs"
          />

          <select
            value={durationFilter}
            onChange={(e) => setDurationFilter(e.target.value as typeof durationFilter)}
            aria-label="Filter by duration"
            className="h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
          >
            <option value="all">Any length</option>
            <option value="short">Under 25m</option>
            <option value="medium">25m – 60m</option>
            <option value="long">Over 60m</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort sessions"
            className="h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="longest">Longest</option>
            <option value="shortest">Shortest</option>
            <option value="name">Title A–Z</option>
          </select>
        </div>

        {(query || subjectFilter !== "all" || dateFilter || durationFilter !== "all") && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Showing {filtered.length} of {sessions.length} session(s)
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery("");
                setSubjectFilter("all");
                setDateFilter("");
                setDurationFilter("all");
              }}
            >
              <X className="size-3.5" />
              Clear filters
            </Button>
          </div>
        )}

        {paged.length === 0 ? (
          <EmptyState
            icon={<History className="size-5" />}
            title="No sessions match"
            description="Start a focus session or log manual study time to see your history here."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="glass-panel hidden overflow-x-auto rounded-2xl md:block">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b border-white/10 bg-white/[0.03] text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Session</th>
                    <th className="px-4 py-3 font-medium">Subject</th>
                    <th className="px-4 py-3 font-medium">Completed</th>
                    <th className="px-4 py-3 text-right font-medium">Duration</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {paged.map((session, idx) => {
                    const key = dateKey(session.timestamp);
                    const prevKey = idx > 0 ? dateKey(paged[idx - 1].timestamp) : "";
                    const showDateBanner = key !== prevKey;
                    const linkedTaskTitle = session.taskId ? taskMap.get(session.taskId) : undefined;
                    return (
                      <React.Fragment key={session.__storageId || String(session.id)}>
                        {showDateBanner && (
                          <tr className="bg-white/[0.02]">
                            <td colSpan={5} className="px-4 py-2 text-[11px] font-semibold text-muted-foreground">
                              {new Date(session.timestamp).toLocaleDateString(undefined, {
                                weekday: "long",
                                month: "long",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </td>
                          </tr>
                        )}
                        <tr className="transition-colors hover:bg-white/[0.03]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{session.name}</p>
                            {linkedTaskTitle && (
                              <p className="text-[11px] text-[var(--sw-accent,#C8E6D5)]">
                                Task: {linkedTaskTitle}
                              </p>
                            )}
                            {session.notes && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                {session.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {session.subject ? (
                              <Badge variant="accent">{session.subject}</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">Untagged</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {new Date(session.timestamp).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatDuration(session.duration)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => openEdit(session)}
                                aria-label={`Edit ${session.name}`}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => void handleDelete(session)}
                                className="hover:text-destructive"
                                aria-label={`Delete ${session.name}`}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {paged.map((session) => (
                <div
                  key={session.__storageId || String(session.id)}
                  className="glass-panel rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{session.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {new Date(session.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="accent">{formatDuration(session.duration)}</Badge>
                  </div>
                  {session.notes && (
                    <p className="mt-2 text-xs text-muted-foreground">{session.notes}</p>
                  )}
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {session.subject || "Untagged"}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button size="icon-sm" variant="ghost" onClick={() => openEdit(session)}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => void handleDelete(session)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {filtered.length > visibleLimit && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                >
                  Show more ({filtered.length - visibleLimit} remaining)
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit Session Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit study session</DialogTitle>
            <DialogDescription>Update title, subject, duration, or study notes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-sess-name">Title</Label>
              <Input
                id="edit-sess-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-sess-subj">Subject</Label>
                <Input
                  id="edit-sess-subj"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-sess-mins">Duration (minutes)</Label>
                <Input
                  id="edit-sess-mins"
                  type="number"
                  min={1}
                  max={1440}
                  value={editMinutes}
                  onChange={(e) => setEditMinutes(Number(e.target.value) || 1)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-sess-notes">Notes</Label>
              <Textarea
                id="edit-sess-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit">
                <Check className="size-4" />
                Save changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ManualSessionDialog open={manualOpen} onOpenChange={setManualOpen} />
    </WorkspaceShell>
  );
}

export default function SessionsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <SessionsContent />
    </Suspense>
  );
}
