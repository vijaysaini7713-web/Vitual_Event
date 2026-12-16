import { Download, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { backend } from '../../lib/backend';
import { useApp, useCollection } from '../../lib/hooks';
import type { Meeting, Quiz } from '../../lib/types';
import { downloadCsv, fmtTime, isStaff, nowIso, uid } from '../../lib/util';
import { MediaThumb } from '../../components/MediaPicker';
import { Badge, Button, Empty, Field, inputCls, Modal, Tabs, toast } from '../../components/ui';
import { Card, PageHeader } from './AdminApp';

export default function EngagementPage() {
  const [tab, setTab] = useState<'quiz' | 'posters' | 'meetings'>('quiz');
  return (
    <div>
      <PageHeader title="Engagement" sub="Quizzes, feedback forms, e-poster voting and meetings." />
      <div className="space-y-4 p-6">
        <div className="max-w-md"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'quiz', label: 'Quiz & feedback' }, { id: 'posters', label: 'E-posters' }, { id: 'meetings', label: 'Meetings' }]} /></div>
        {tab === 'quiz' && <Quizzes />}
        {tab === 'posters' && <Posters />}
        {tab === 'meetings' && <MeetingsAdmin />}
      </div>
    </div>
  );
}

function Quizzes() {
  const [quizzes] = useCollection('quizzes');
  const [responses] = useCollection('quizResponses');
  const [sessions] = useCollection('sessions');
  const [edit, setEdit] = useState<Quiz | null>(null);
  const [results, setResults] = useState<Quiz | null>(null);
  const blank = (kind: Quiz['kind']): Quiz => ({
    id: uid('quiz_'), title: kind === 'quiz' ? 'New quiz' : 'Session feedback', kind, status: 'draft', createdAt: nowIso(),
    questions: kind === 'quiz' ? [{ q: 'Question 1', type: 'choice', options: ['Option A', 'Option B'], correct: 0 }] : [{ q: 'How would you rate this session?', type: 'rating' }, { q: 'Any suggestions?', type: 'text' }],
  });
  return (
    <>
      <div className="flex gap-2">
        <Button onClick={() => setEdit(blank('quiz'))}><Plus size={15} /> New quiz</Button>
        <Button variant="outline" onClick={() => setEdit(blank('feedback'))}><Plus size={15} /> New feedback form</Button>
      </div>
      <div className="space-y-2">
        {!quizzes.length && <Empty>No quizzes or feedback forms yet.</Empty>}
        {quizzes.map((q) => {
          const n = responses.filter((r) => r.quizId === q.id).length;
          return (
            <Card key={q.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">{q.title} <Badge color={q.kind === 'quiz' ? 'yellow' : 'blue'}>{q.kind}</Badge> <Badge color={q.status === 'open' ? 'green' : 'neutral'}>{q.status}</Badge></div>
                <div className="text-xs text-neutral-500">{q.questions.length} questions · {n} responses {q.sessionId && `· ${sessions.find((s) => s.id === q.sessionId)?.title ?? ''}`}</div>
              </div>
              <Button size="sm" variant={q.status === 'open' ? 'dark' : 'success'} onClick={() => backend.put('quizzes', { ...q, status: q.status === 'open' ? 'closed' : 'open' })}>{q.status === 'open' ? 'Close' : 'Open for attendees'}</Button>
              <Button size="sm" variant="outline" onClick={() => setResults(q)}>Results</Button>
              <Button size="sm" variant="ghost" onClick={() => setEdit(q)}>Edit</Button>
            </Card>
          );
        })}
      </div>
      {edit && <QuizEditor quiz={edit} onClose={() => setEdit(null)} />}
      <Modal open={!!results} onClose={() => setResults(null)} title={`Results – ${results?.title ?? ''}`} wide>
        {results && <QuizResults quiz={results} />}
      </Modal>
    </>
  );
}

function QuizEditor({ quiz, onClose }: { quiz: Quiz; onClose: () => void }) {
  const [q, setQ] = useState(quiz);
  const [sessions] = useCollection('sessions');
  const setQn = (i: number, p: Partial<Quiz['questions'][0]>) => setQ({ ...q, questions: q.questions.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <Modal open onClose={onClose} title={q.kind === 'quiz' ? 'Quiz' : 'Feedback form'} wide>
      <div className="space-y-3 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title"><input className={inputCls} value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} /></Field>
          <Field label="Linked session (optional)">
            <select className={inputCls} value={q.sessionId ?? ''} onChange={(e) => setQ({ ...q, sessionId: e.target.value || undefined })}>
              <option value="">— whole event —</option>
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </Field>
        </div>
        {q.questions.map((x, i) => (
          <div key={i} className="space-y-2 rounded-xl border p-3">
            <div className="flex gap-2">
              <input className={inputCls} value={x.q} onChange={(e) => setQn(i, { q: e.target.value })} />
              <select className={inputCls + ' w-36'} value={x.type} onChange={(e) => setQn(i, { type: e.target.value as never, options: e.target.value === 'choice' ? x.options ?? ['', ''] : undefined })}>
                <option value="choice">Multiple choice</option>
                <option value="rating">Star rating</option>
                <option value="text">Text answer</option>
              </select>
              <button onClick={() => setQ({ ...q, questions: q.questions.filter((_, j) => j !== i) })} className="rounded p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
            </div>
            {x.type === 'choice' && (
              <div className="space-y-1.5 pl-2">
                {x.options!.map((o, j) => (
                  <div key={j} className="flex items-center gap-2">
                    {q.kind === 'quiz' && <input type="radio" checked={x.correct === j} onChange={() => setQn(i, { correct: j })} title="Correct answer" />}
                    <input className={inputCls} value={o} onChange={(e) => setQn(i, { options: x.options!.map((oo, k) => (k === j ? e.target.value : oo)) })} />
                  </div>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setQn(i, { options: [...x.options!, ''] })}>+ option</Button>
                {q.kind === 'quiz' && <div className="text-[11px] text-neutral-400">Select the radio next to the correct answer.</div>}
              </div>
            )}
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => setQ({ ...q, questions: [...q.questions, { q: 'New question', type: q.kind === 'quiz' ? 'choice' : 'rating', options: q.kind === 'quiz' ? ['', ''] : undefined, correct: 0 }] })}>
          <Plus size={14} /> Add question
        </Button>
        <div className="flex justify-between">
          <Button variant="danger" onClick={async () => { if (confirm('Delete?')) { await backend.remove('quizzes', q.id); onClose(); } }}><Trash2 size={15} /></Button>
          <Button onClick={async () => { await backend.put('quizzes', q); toast('Saved', 'success'); onClose(); }}><Save size={15} /> Save</Button>
        </div>
      </div>
    </Modal>
  );
}

function QuizResults({ quiz }: { quiz: Quiz }) {
  const [responses] = useCollection('quizResponses');
  const rs = responses.filter((r) => r.quizId === quiz.id);
  return (
    <div className="space-y-4 p-5">
      <Button size="sm" variant="outline" onClick={() => downloadCsv(`${quiz.title}.csv`, rs.map((r) => ({ name: r.name, score: r.score ?? '', ...Object.fromEntries(quiz.questions.map((q, i) => [q.q, q.type === 'choice' ? q.options?.[Number(r.answers[i])] : r.answers[i]])), at: r.createdAt })))}>
        <Download size={14} /> Export CSV
      </Button>
      {quiz.questions.map((q, i) => (
        <div key={i}>
          <div className="text-sm font-semibold">{q.q}</div>
          {q.type === 'choice' && q.options!.map((o, j) => {
            const n = rs.filter((r) => r.answers[i] === j).length;
            return (
              <div key={j} className="mt-1 flex items-center gap-2 text-xs">
                <span className="w-40 truncate">{o} {quiz.kind === 'quiz' && q.correct === j && '✓'}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100"><div className="h-full bg-brand" style={{ width: `${rs.length ? (n / rs.length) * 100 : 0}%` }} /></div>
                <span className="w-8 text-right">{n}</span>
              </div>
            );
          })}
          {q.type === 'rating' && <div className="mt-1 text-sm">★ {rs.length ? (rs.reduce((a, r) => a + Number(r.answers[i] || 0), 0) / rs.length).toFixed(1) : '–'} / 5 from {rs.length} people</div>}
          {q.type === 'text' && <ul className="mt-1 space-y-1 text-xs text-neutral-600">{rs.filter((r) => r.answers[i]).map((r) => <li key={r.id}>“{String(r.answers[i])}” – {r.name}</li>)}</ul>}
        </div>
      ))}
      {quiz.kind === 'quiz' && !!rs.length && (
        <div>
          <div className="text-sm font-semibold">Top scorers</div>
          {[...rs].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 10).map((r) => <div key={r.id} className="text-sm">{r.name} – {r.score}</div>)}
        </div>
      )}
    </div>
  );
}

function Posters() {
  const [media] = useCollection('media');
  const [votes] = useCollection('posterVotes');
  const posters = media.filter((m) => m.tags.includes('poster'));
  const count = (id: string) => votes.filter((v) => v.mediaId === id).length;
  return (
    <>
      <p className="text-sm text-neutral-500">Any image or PDF in the media library tagged <code>poster</code> appears in the attendee E-poster gallery.</p>
      {!posters.length ? <Empty>No posters yet.</Empty> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {[...posters].sort((a, b) => count(b.id) - count(a.id)).map((m) => (
            <Card key={m.id} className="overflow-hidden">
              <MediaThumb item={m} className="aspect-[3/4] w-full" />
              <div className="flex items-center justify-between p-2 text-xs"><span className="truncate">{m.name}</span><b>👍 {count(m.id)}</b></div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

export function MeetingsAdmin({ boothId }: { boothId?: string }) {
  const { me } = useApp();
  const [meetings] = useCollection('meetings');
  const [booths] = useCollection('booths');
  const list = meetings.filter((m) => (boothId ? m.boothId === boothId : true)).sort((a, b) => a.start.localeCompare(b.start));
  const setStatus = (m: Meeting, status: Meeting['status']) => backend.put('meetings', { ...m, status });
  return (
    <div className="overflow-x-auto rounded-2xl border bg-white">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
          <tr>{['When', 'Visitor', 'With', 'Note', 'Status', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {list.map((m) => (
            <tr key={m.id}>
              <td className="whitespace-nowrap px-3 py-2">{fmtTime(m.start)}</td>
              <td className="px-3 py-2 font-medium">{m.requesterName}</td>
              <td className="px-3 py-2">{m.boothId ? booths.find((b) => b.id === m.boothId)?.name : 'Attendee'}</td>
              <td className="max-w-xs px-3 py-2 text-xs text-neutral-500">{m.note}</td>
              <td className="px-3 py-2"><Badge color={m.status === 'confirmed' ? 'green' : m.status === 'requested' ? 'yellow' : 'neutral'}>{m.status}</Badge></td>
              <td className="whitespace-nowrap px-3 py-2">
                {m.status === 'requested' && (isStaff(me?.role) || m.boothId === me?.boothId) && (
                  <>
                    <Button size="sm" variant="success" onClick={() => setStatus(m, 'confirmed')}>Confirm</Button>{' '}
                    <Button size="sm" variant="ghost" onClick={() => setStatus(m, 'declined')}>Decline</Button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && <Empty>No meetings booked yet.</Empty>}
    </div>
  );
}
