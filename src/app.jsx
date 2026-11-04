import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

const STORAGE_KEY = 'k-synthetic-workshop-queue-v1';
const STATUSES = ['Queued', 'In progress', 'Done'];
const SEED = [
  { id: 104, title: 'Calibrate the label printer', customer: 'Aster Workshop', status: 'Queued', cents: 4500, window: 'Today', notes: 'Check the feed and run a test label.' },
  { id: 103, title: 'Refresh the entrance signage', customer: 'Northline Studio', status: 'In progress', cents: 12500, window: 'Today', notes: 'Keep the existing sign dimensions.' },
  { id: 102, title: 'Service the shared coffee grinder', customer: 'Tern Café', status: 'Queued', cents: 0, window: 'This week', notes: 'Fictional no-charge service example.' },
  { id: 101, title: 'Repair the display shelf', customer: 'Birch Room', status: 'Done', cents: 8750, window: 'This week', notes: 'Sample completed job.' },
];

const money = (cents) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const jobNumber = (id) => `WQ-${id}`;
const statusClass = (status) => status === 'In progress' ? 'progress' : status.toLowerCase();

function readJobs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED;
    const data = JSON.parse(raw);
    const valid = Array.isArray(data) && data.length > 0 && data.every((job) =>
      Number.isInteger(job.id) && job.id > 0 && typeof job.title === 'string' && job.title.trim() &&
      typeof job.customer === 'string' && job.customer.trim() && STATUSES.includes(job.status) &&
      Number.isSafeInteger(job.cents) && job.cents >= 0 && job.cents <= 100000000 &&
      ['Today', 'This week'].includes(job.window) && typeof job.notes === 'string'
    ) && new Set(data.map((job) => job.id)).size === data.length;
    return valid ? data : SEED;
  } catch {
    return SEED;
  }
}

function emptyDraft() {
  return { title: '', customer: '', estimate: '0.00', status: 'Queued', window: 'Today', notes: '' };
}

function Icon({ name, ...props }) {
  const paths = {
    plus: <path d="M12 5v14M5 12h14" />,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    arrow: <path d="m9 6 6 6-6 6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    check: <path d="m5 12 4 4L19 6" />,
    toolbox: <><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 11h18M10 10v3h4v-3" /><rect x="3" y="7" width="18" height="14" rx="3" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}

function App() {
  const [jobs, setJobs] = useState(readJobs);
  const [filter, setFilter] = useState('All jobs');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const [failNext, setFailNext] = useState(false);
  const [notice, setNotice] = useState('');
  const dialog = useRef(null);
  const titleField = useRef(null);
  const customerField = useRef(null);
  const estimateField = useRef(null);
  const searchField = useRef(null);
  const origin = useRef(null);
  const saving = useRef(false);

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((status) => [status, jobs.filter((job) => job.status === status).length])), [jobs]);
  const visible = useMemo(() => jobs.filter((job) =>
    (filter === 'All jobs' || job.status === filter) &&
    `${jobNumber(job.id)} ${job.title} ${job.customer}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [jobs, filter, query]);

  useEffect(() => {
    if (editor && !dialog.current.open) {
      dialog.current.showModal();
      titleField.current.focus();
    }
  }, [Boolean(editor)]);

  function openEditor(job, trigger) {
    origin.current = trigger;
    setError(null);
    setNotice('');
    setEditor({ id: job?.id ?? null, draft: job ? {
      ...job, estimate: (job.cents / 100).toFixed(2),
    } : emptyDraft() });
  }

  function finishEditor() {
    dialog.current.close();
    setEditor(null);
    setError(null);
    requestAnimationFrame(() => {
      (origin.current?.isConnected ? origin.current : searchField.current)?.focus();
    });
  }

  function cancelEditor() {
    if (!saving.current) finishEditor();
  }

  function changeField(field, value) {
    setEditor((current) => ({ ...current, draft: { ...current.draft, [field]: value } }));
    setError(null);
  }

  function invalid(field, message, ref) {
    setError({ field, message });
    ref.current.focus();
  }

  async function saveJob(event) {
    event.preventDefault();
    if (saving.current || !editor) return;
    const draft = editor.draft;
    if (!draft.title.trim()) return invalid('title', 'Give the job a title.', titleField);
    if (!draft.customer.trim()) return invalid('customer', 'Add the fictional customer name.', customerField);
    const value = draft.estimate.trim();
    if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value)) {
      return invalid('estimate', 'Use a non-negative amount with up to two decimal places, such as 0 or 12.50.', estimateField);
    }
    const [whole, fraction = ''] = value.split('.');
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(cents) || cents > 100000000) {
      return invalid('estimate', 'Keep the demo estimate at or below $1,000,000.', estimateField);
    }
    saving.current = true;
    setPending(true);
    setError(null);
    const shouldFail = failNext;
    setFailNext(false);
    await new Promise((resolve) => setTimeout(resolve, 700));
    try {
      if (shouldFail) throw new Error('simulated');
      const job = {
        id: editor.id ?? Math.max(...jobs.map((item) => item.id), 100) + 1,
        title: draft.title.trim(), customer: draft.customer.trim(), cents,
        status: draft.status, window: draft.window, notes: draft.notes.trim(),
      };
      const next = editor.id ? jobs.map((item) => item.id === editor.id ? job : item) : [job, ...jobs];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setJobs(next);
      if (!editor.id) { setFilter('All jobs'); setQuery(''); }
      setNotice(`${jobNumber(job.id)} ${editor.id ? 'updated' : 'created'} in this browser.`);
      finishEditor();
    } catch (cause) {
      setError({ field: 'save', message: cause.message === 'simulated'
        ? 'Demo save failed. Your edits are still here. Retry or cancel.'
        : 'Browser storage is unavailable. Your edits are still here; nothing was saved.' });
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function resetDemo() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED));
      setJobs(SEED); setFilter('All jobs'); setQuery(''); setFailNext(false);
      setNotice('The four fictional sample jobs have been restored.');
    } catch {
      setNotice('Browser storage is unavailable. The demo could not be reset.');
    }
  }

  const draft = editor?.draft ?? emptyDraft();
  const errorProps = (field) => ({ 'aria-invalid': error?.field === field || undefined, 'aria-describedby': error?.field === field ? 'editor-error' : undefined });

  return <>
    <a className="skip-link" href="#jobs">Skip to jobs</a>
    <header className="topbar">
      <div className="brand"><span className="brand-icon"><Icon name="toolbox" /></span><span>Workshop<span className="brand-light"> queue</span></span></div>
      <span className="sample-tag">Synthetic React work sample</span>
    </header>
    <main>
      <section className="intro" aria-labelledby="page-title">
        <div><p className="eyebrow">A little structure. A clearer day.</p><h1 id="page-title">Today, in order.</h1><p className="intro-copy">Keep the work moving, one well-kept job at a time.</p></div>
        <button className="button primary" onClick={(event) => openEditor(null, event.currentTarget)}><Icon name="plus" />New job</button>
      </section>
      <section className="summary" aria-label="Job totals">
        {STATUSES.map((status) => <div className={`summary-card ${statusClass(status)}`} key={status}>
          <span className="summary-label"><span className="dot" />{status}</span><strong>{counts[status]}</strong>
          <span className="summary-caption">{status === 'Queued' ? 'Ready for the next step' : status === 'In progress' ? 'Work is under way' : 'A little room to breathe'}</span>
        </div>)}
      </section>
      <section className="queue" id="jobs" aria-labelledby="queue-title">
        <div className="queue-heading"><div><h2 id="queue-title">The workbench</h2><p>{jobs.length} fictional jobs · estimates in USD</p></div><span className="local-pill"><span />Local demo</span></div>
        <div className="toolbar">
          <div className="filters" aria-label="Filter jobs by status">
            {['All jobs', ...STATUSES].map((status) => <button key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status}<span>{status === 'All jobs' ? jobs.length : counts[status]}</span></button>)}
          </div>
          <label className="search"><Icon name="search" /><span className="sr-only">Search jobs</span><input ref={searchField} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search jobs or customers" type="search" /></label>
        </div>
        <div className="list-labels" aria-hidden="true"><span>Job</span><span>Details</span><span>Status</span><span>Estimate</span><span /></div>
        <div className="job-list">
          {visible.map((job) => <button className="job-row" key={job.id} aria-label={`Edit ${jobNumber(job.id)}: ${job.title}`} onClick={(event) => openEditor(job, event.currentTarget)}>
            <span className="job-id">{jobNumber(job.id)}</span>
            <span className="job-detail"><strong>{job.title}</strong><span>{job.customer}<span className="separator">·</span>{job.window}</span></span>
            <span className={`status ${statusClass(job.status)}`}><span className="dot" />{job.status}</span>
            <span className="estimate">{money(job.cents)}</span><Icon className="row-arrow" name="arrow" />
          </button>)}
          {!visible.length && <div className="empty"><Icon name="search" /><h3>No jobs found</h3><p>Try another search or status filter.</p><button className="button secondary" onClick={() => { setQuery(''); setFilter('All jobs'); }}>Show all jobs</button></div>}
        </div>
        <div className="queue-footer"><span aria-live="polite">Showing {visible.length} of {jobs.length} jobs</span><span>Select a job to make a change <span aria-hidden="true">↗</span></span></div>
      </section>
      <div className="notice" role="status" aria-live="polite">{notice && <><Icon name="check" />{notice}</>}</div>
      <footer className="demo-footer"><div><strong>Built to be explored.</strong><p>Fictional jobs. Browser-only storage. Saves and errors are simulated.</p></div><details><summary>Demo controls</summary><div className="demo-controls"><label><input type="checkbox" checked={failNext} disabled={pending} onChange={(event) => setFailNext(event.target.checked)} />Fail the next save</label><button onClick={resetDemo} className="text-button">Reset demo</button></div></details></footer>
    </main>
    <dialog ref={dialog} aria-labelledby="editor-heading" onCancel={(event) => { event.preventDefault(); cancelEditor(); }}>
      <form onSubmit={saveJob} noValidate>
        <div className="editor-heading"><div><p className="eyebrow">{editor?.id ? jobNumber(editor.id) : 'A fresh start'}</p><h2 id="editor-heading">{editor?.id ? 'Make a little progress.' : 'Add a new job.'}</h2></div><button type="button" className="icon-button" aria-label="Close editor" disabled={pending} onClick={cancelEditor}><Icon name="close" /></button></div>
        <fieldset disabled={pending}>
          <label>Job title<input ref={titleField} value={draft.title} onChange={(event) => changeField('title', event.target.value)} maxLength={120} {...errorProps('title')} /></label>
          <label>Fictional customer<input ref={customerField} value={draft.customer} onChange={(event) => changeField('customer', event.target.value)} maxLength={100} {...errorProps('customer')} /></label>
          <div className="field-pair"><label>Estimate (USD)<input ref={estimateField} inputMode="decimal" value={draft.estimate} onChange={(event) => changeField('estimate', event.target.value)} {...errorProps('estimate')} /></label><label>Status<select value={draft.status} onChange={(event) => changeField('status', event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label></div>
          <label>When<select value={draft.window} onChange={(event) => changeField('window', event.target.value)}><option>Today</option><option>This week</option></select></label>
          <label>Notes <span className="optional">optional</span><textarea value={draft.notes} onChange={(event) => changeField('notes', event.target.value)} rows={3} maxLength={500} /></label>
        </fieldset>
        {error && <p className="error" id="editor-error" role="alert">{error.message}</p>}
        <div className="editor-footer"><p>Changes stay in this browser.</p><div><button type="button" className="button secondary" disabled={pending} onClick={cancelEditor}>Cancel changes</button><button className="button primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save job'}</button></div></div>
      </form>
    </dialog>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
