import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
     access_codes_api,
     type AccessCodeBatch,
     type AccessCodeDetail,
     type AccessCodeRow,
} from '../api/access-codes.api';
import { useBooks } from '../../books/hooks/use_books';
import { useDebounce } from '../../../hooks/use_debounce';
import './Access_Codes_Page.scss';

const when = (v?: string | null) =>
     v
          ? new Date(v).toLocaleString('en-IN', {
                 day: '2-digit',
                 month: 'short',
                 year: 'numeric',
                 hour: '2-digit',
                 minute: '2-digit',
            })
          : '—';

const onlyDate = (v?: string | null) =>
     v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No expiry';

const statusOf = (c: AccessCodeRow) => {
     if (!c.is_active) return 'disabled';
     if (c.expires_at && new Date(c.expires_at) <= new Date()) return 'expired';
     if (c.used_count >= c.max_uses) return 'used';
     return 'active';
};

const Access_Codes_Page = () => {
     const { books, fetchBooks } = useBooks();

     const [rows, setRows] = useState<AccessCodeRow[]>([]);
     const [total, setTotal] = useState(0);
     const [batches, setBatches] = useState<AccessCodeBatch[]>([]);
     const [isLoading, setIsLoading] = useState(false);
     const [busy, setBusy] = useState(false);

     const [page, setPage] = useState(1);
     const [search, setSearch] = useState('');
     const debouncedSearch = useDebounce(search, 300);
     const [bookFilter, setBookFilter] = useState('');
     const [batchFilter, setBatchFilter] = useState('');
     const [statusFilter, setStatusFilter] = useState('all');

     const [showForm, setShowForm] = useState(false);
     const [form, setForm] = useState({
          book_id: '',
          quantity: 20,
          max_uses: 1,
          expires_at: '2027-03-31',
          label: '',
          batch: '',
          prefix: '',
          emails: '',
     });
     const [justCreated, setJustCreated] = useState<{ code: string; email: string | null }[]>([]);
     const [perEmail, setPerEmail] = useState(false);

     const [detail, setDetail] = useState<AccessCodeDetail | null>(null);

     const limit = 50;
     const totalPages = Math.max(1, Math.ceil(total / limit));

     const load = useCallback(async () => {
          setIsLoading(true);
          try {
               const data = await access_codes_api.list({
                    page,
                    limit,
                    search: debouncedSearch || undefined,
                    book_id: bookFilter || undefined,
                    batch: batchFilter || undefined,
                    status: statusFilter,
               });
               setRows(data.codes);
               setTotal(data.total);
          } catch (err: any) {
               toast.error(err.response?.data?.message || 'Failed to load codes');
          } finally {
               setIsLoading(false);
          }
     }, [page, debouncedSearch, bookFilter, batchFilter, statusFilter]);

     const loadBatches = useCallback(async () => {
          try {
               setBatches(await access_codes_api.batches());
          } catch {
               /* the filter just stays empty */
          }
     }, []);

     useEffect(() => {
          load();
     }, [load]);
     useEffect(() => {
          loadBatches();
          fetchBooks();
     }, [loadBatches, fetchBooks]);
     useEffect(() => {
          setPage(1);
     }, [debouncedSearch, bookFilter, batchFilter, statusFilter]);

     const sellableBooks = useMemo(() => books.filter((b) => !b.set_parent_id), [books]);

     // Accepts anything people actually paste: commas, semicolons, newlines,
     // tabs, spaces, or "Name <a@b.com>".
     const parsedEmails = useMemo(() => {
          const found = form.emails.match(/[^\s,;<>"']+@[^\s,;<>"']+\.[^\s,;<>"']+/g) || [];
          return [...new Set(found.map((e) => e.trim().toLowerCase()))];
     }, [form.emails]);

     const createCodes = async () => {
          if (!form.book_id) {
               toast.error('Choose a book');
               return;
          }
          if (perEmail && parsedEmails.length === 0) {
               toast.error('Add at least one email address');
               return;
          }
          setBusy(true);
          try {
               const res = await access_codes_api.create({
                    book_id: form.book_id,
                    quantity: Number(form.quantity) || 1,
                    max_uses: Number(form.max_uses) || 1,
                    expires_at: form.expires_at || null,
                    label: form.label || undefined,
                    batch: form.batch || undefined,
                    prefix: form.prefix || undefined,
                    emails: perEmail ? parsedEmails : undefined,
               });
               setJustCreated(
                    res.data.codes.map((c) => ({ code: c.code, email: c.assigned_email }))
               );
               toast.success(res.message);
               await load();
               await loadBatches();
          } catch (err: any) {
               toast.error(err.response?.data?.message || 'Failed to create codes');
          } finally {
               setBusy(false);
          }
     };

     const toggleActive = async (row: AccessCodeRow) => {
          setBusy(true);
          try {
               await access_codes_api.update(row.id, { is_active: !row.is_active });
               toast.success(row.is_active ? 'Code switched off' : 'Code switched on');
               await load();
          } catch (err: any) {
               toast.error(err.response?.data?.message || 'Failed to update');
          } finally {
               setBusy(false);
          }
     };

     const removeCode = async (row: AccessCodeRow) => {
          const warn =
               row.used_count > 0
                    ? `${row.code} has been redeemed ${row.used_count} time(s). It will be kept — switch it off instead.`
                    : `Delete ${row.code}? It has never been redeemed.`;
          if (!window.confirm(warn)) return;

          setBusy(true);
          try {
               const res = await access_codes_api.remove(row.id);
               toast.success(res.message);
               await load();
               await loadBatches();
          } catch (err: any) {
               toast.error(err.response?.data?.message || 'Failed to delete');
          } finally {
               setBusy(false);
          }
     };

     const openDetail = async (row: AccessCodeRow) => {
          try {
               setDetail(await access_codes_api.detail(row.id));
          } catch (err: any) {
               toast.error(err.response?.data?.message || 'Failed to load the code');
          }
     };

     const reassign = async (row: AccessCodeDetail) => {
          const next = window.prompt(
               'Which email should this code work for? Leave empty to let anyone signed in redeem it.',
               row.assigned_email || ''
          );
          if (next === null) return;
          const trimmed = next.trim().toLowerCase();
          if (trimmed && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
               toast.error('That does not look like an email address');
               return;
          }
          try {
               await access_codes_api.update(row.id, { assigned_email: trimmed || null });
               toast.success(trimmed ? `Code now works for ${trimmed}` : 'Code is open to anyone signed in');
               setDetail(await access_codes_api.detail(row.id));
               await load();
          } catch (err: any) {
               toast.error(err.response?.data?.message || 'Could not change the address');
          }
     };

     const copyList = (codes: string[]) => {
          navigator.clipboard
               ?.writeText(codes.join('\n'))
               .then(() => toast.success(`${codes.length} code(s) copied`))
               .catch(() => toast.error('Could not copy'));
     };

     const exportCsv = () => {
          const header = 'code,book,batch,assigned_email,uses_used,max_uses,status,expires_at\n';
          const body = rows
               .map((r) =>
                    [
                         r.code,
                         `"${(r.book_title || '').replace(/"/g, '""')}"`,
                         r.batch || '',
                         r.assigned_email || '',
                         r.used_count,
                         r.max_uses,
                         statusOf(r),
                         r.expires_at ? new Date(r.expires_at).toISOString().slice(0, 10) : '',
                    ].join(',')
               )
               .join('\n');

          const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `access-codes-${new Date().toISOString().slice(0, 10)}.csv`;
          a.click();
          URL.revokeObjectURL(url);
     };

     const unusedOnPage = rows.filter((r) => r.used_count === 0).map((r) => r.code);

     return (
          <div className="ac_page">
               <div className="ac_page__header">
                    <div>
                         <h1 className="ac_page__title">Access Codes</h1>
                         <p className="ac_page__subtitle">
                              Codes that unlock one book for free, with no payment step. Readers
                              redeem at <code>/redeem</code>; the book then stays in their library.
                         </p>
                    </div>
                    <button
                         type="button"
                         className="ac_page__primary"
                         onClick={() => {
                              setShowForm((v) => !v);
                              setJustCreated([]);
                         }}
                    >
                         {showForm ? 'Close' : 'Generate codes'}
                    </button>
               </div>

               {showForm && (
                    <section className="ac_page__form_card">
                         <div className="ac_page__modes">
                              <button
                                   type="button"
                                   className={!perEmail ? 'is_on' : ''}
                                   onClick={() => setPerEmail(false)}
                              >
                                   Open codes
                                   <small>Anyone signed in can redeem</small>
                              </button>
                              <button
                                   type="button"
                                   className={perEmail ? 'is_on' : ''}
                                   onClick={() => setPerEmail(true)}
                              >
                                   One code per email
                                   <small>Only that person can redeem</small>
                              </button>
                         </div>

                         <div className="ac_page__form_grid">
                              <label>
                                   <span>Book</span>
                                   <select
                                        value={form.book_id}
                                        onChange={(e) => setForm((f) => ({ ...f, book_id: e.target.value }))}
                                   >
                                        <option value="">Choose a book...</option>
                                        {sellableBooks.map((b) => (
                                             <option key={b.id} value={b.id}>
                                                  {b.title}
                                             </option>
                                        ))}
                                   </select>
                              </label>
                              {perEmail ? (
                                   <label className="ac_page__wide">
                                        <span>Email addresses</span>
                                        <textarea
                                             rows={6}
                                             value={form.emails}
                                             placeholder={'one@company.com\ntwo@company.com'}
                                             onChange={(e) => setForm((f) => ({ ...f, emails: e.target.value }))}
                                        />
                                        <small>
                                             {parsedEmails.length} address(es) found. One single-use code each,
                                             and it only works for that account. Paste from a sheet - commas,
                                             spaces or new lines all work.
                                        </small>
                                   </label>
                              ) : (
                                   <>
                                        <label>
                                             <span>How many codes</span>
                                             <input
                                                  type="number"
                                                  min={1}
                                                  max={500}
                                                  value={form.quantity}
                                                  onChange={(e) => setForm((f) => ({ ...f, quantity: Number(e.target.value) }))}
                                             />
                                        </label>
                                        <label>
                                             <span>Uses per code</span>
                                             <input
                                                  type="number"
                                                  min={1}
                                                  value={form.max_uses}
                                                  onChange={(e) => setForm((f) => ({ ...f, max_uses: Number(e.target.value) }))}
                                             />
                                             <small>1 = single-use. Higher = one shared code, one use per account.</small>
                                        </label>
                                   </>
                              )}
                              <label>
                                   <span>Last date to redeem</span>
                                   <input
                                        type="date"
                                        value={form.expires_at}
                                        onChange={(e) => setForm((f) => ({ ...f, expires_at: e.target.value }))}
                                   />
                              </label>
                              <label>
                                   <span>Batch</span>
                                   <input
                                        type="text"
                                        value={form.batch}
                                        placeholder="DPDP-LAB-FEB27"
                                        onChange={(e) => setForm((f) => ({ ...f, batch: e.target.value }))}
                                   />
                                   <small>Groups codes so you can find them and make more later.</small>
                              </label>
                              <label>
                                   <span>Code prefix (optional)</span>
                                   <input
                                        type="text"
                                        value={form.prefix}
                                        placeholder="DPDP"
                                        maxLength={6}
                                        onChange={(e) => setForm((f) => ({ ...f, prefix: e.target.value.toUpperCase() }))}
                                   />
                              </label>
                              <label className="ac_page__wide">
                                   <span>Note</span>
                                   <input
                                        type="text"
                                        value={form.label}
                                        placeholder="DPDP Readiness Lab, 5 February 2027"
                                        onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                                   />
                              </label>
                         </div>

                         <button
                              type="button"
                              className="ac_page__primary"
                              onClick={createCodes}
                              disabled={busy}
                         >
                              {busy ? 'Generating...' : 'Generate'}
                         </button>

                         {justCreated.length > 0 && (
                              <div className="ac_page__created">
                                   <div className="ac_page__created_head">
                                        <strong>{justCreated.length} new code(s)</strong>
                                        <button
                                             type="button"
                                             onClick={() =>
                                                  copyList(
                                                       justCreated.map((c) =>
                                                            c.email ? `${c.email},${c.code}` : c.code
                                                       )
                                                  )
                                             }
                                        >
                                             Copy all
                                        </button>
                                   </div>
                                   <textarea
                                        readOnly
                                        rows={Math.min(12, justCreated.length)}
                                        value={justCreated
                                             .map((c) => (c.email ? `${c.email},${c.code}` : c.code))
                                             .join('\n')}
                                   />
                              </div>
                         )}
                    </section>
               )}

               <div className="ac_page__toolbar">
                    <input
                         className="ac_page__search"
                         placeholder="Search a code..."
                         value={search}
                         onChange={(e) => setSearch(e.target.value)}
                    />
                    <select value={bookFilter} onChange={(e) => setBookFilter(e.target.value)}>
                         <option value="">All books</option>
                         {sellableBooks.map((b) => (
                              <option key={b.id} value={b.id}>
                                   {b.title}
                              </option>
                         ))}
                    </select>
                    <select value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
                         <option value="">All batches</option>
                         {batches
                              .filter((b) => b.batch)
                              .map((b) => (
                                   <option key={`${b.batch}-${b.book_id}`} value={b.batch as string}>
                                        {b.batch} ({b.redeemed}/{b.codes} used)
                                   </option>
                              ))}
                    </select>
                    <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                         <option value="all">Any status</option>
                         <option value="active">Active</option>
                         <option value="used">Fully used</option>
                         <option value="expired">Expired</option>
                         <option value="disabled">Switched off</option>
                    </select>
                    <span className="ac_page__count">{total} code(s)</span>
                    <button type="button" className="ac_page__ghost" onClick={() => copyList(unusedOnPage)} disabled={!unusedOnPage.length}>
                         Copy unused
                    </button>
                    <button type="button" className="ac_page__ghost" onClick={exportCsv} disabled={!rows.length}>
                         Export CSV
                    </button>
               </div>

               <div className="ac_page__table_wrap">
                    <table className="ac_page__table">
                         <thead>
                              <tr>
                                   <th>Code</th>
                                   <th>Book</th>
                                   <th>Batch</th>
                                   <th>Issued to</th>
                                   <th>Uses</th>
                                   <th>Expires</th>
                                   <th>Status</th>
                                   <th />
                              </tr>
                         </thead>
                         <tbody>
                              {isLoading ? (
                                   <tr>
                                        <td colSpan={7} className="ac_page__empty">Loading...</td>
                                   </tr>
                              ) : rows.length === 0 ? (
                                   <tr>
                                        <td colSpan={7} className="ac_page__empty">No codes yet.</td>
                                   </tr>
                              ) : (
                                   rows.map((row) => (
                                        <tr key={row.id}>
                                             <td>
                                                  <button type="button" className="ac_page__code" onClick={() => openDetail(row)}>
                                                       {row.code}
                                                  </button>
                                             </td>
                                             <td className="ac_page__book">{row.book_title}</td>
                                             <td>{row.batch || '—'}</td>
                                             <td className="ac_page__email">
                                                  {row.assigned_email || <span className="ac_page__muted">Anyone</span>}
                                             </td>
                                             <td>
                                                  {row.used_count}/{row.max_uses}
                                             </td>
                                             <td>{onlyDate(row.expires_at)}</td>
                                             <td>
                                                  <span className={`ac_page__status ac_page__status--${statusOf(row)}`}>
                                                       {statusOf(row)}
                                                  </span>
                                             </td>
                                             <td className="ac_page__actions">
                                                  <button type="button" onClick={() => openDetail(row)}>Details</button>
                                                  <button type="button" onClick={() => toggleActive(row)} disabled={busy}>
                                                       {row.is_active ? 'Switch off' : 'Switch on'}
                                                  </button>
                                                  <button
                                                       type="button"
                                                       className="ac_page__danger"
                                                       onClick={() => removeCode(row)}
                                                       disabled={busy}
                                                  >
                                                       Delete
                                                  </button>
                                             </td>
                                        </tr>
                                   ))
                              )}
                         </tbody>
                    </table>
               </div>

               {totalPages > 1 && (
                    <div className="ac_page__pager">
                         <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                              Previous
                         </button>
                         <span>
                              Page {page} of {totalPages}
                         </span>
                         <button
                              type="button"
                              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                              disabled={page === totalPages}
                         >
                              Next
                         </button>
                    </div>
               )}

               {detail && (
                    <div className="ac_page__drawer_backdrop" onClick={() => setDetail(null)}>
                         <aside className="ac_page__drawer" onClick={(e) => e.stopPropagation()}>
                              <div className="ac_page__drawer_head">
                                   <div>
                                        <h2>{detail.code}</h2>
                                        <p>{detail.book_title}</p>
                                   </div>
                                   <button type="button" onClick={() => setDetail(null)}>×</button>
                              </div>

                              <dl className="ac_page__facts">
                                   <dt>Issued to</dt>
                                   <dd>
                                        {detail.assigned_email || (
                                             <span className="ac_page__muted">Anyone signed in</span>
                                        )}{' '}
                                        <button
                                             type="button"
                                             className="ac_page__link"
                                             onClick={() => reassign(detail)}
                                        >
                                             Change
                                        </button>
                                   </dd>
                                   <dt>Uses</dt>
                                   <dd>
                                        {detail.used_count} of {detail.max_uses} ({Math.max(0, detail.max_uses - detail.used_count)} left)
                                   </dd>
                                   <dt>Expires</dt>
                                   <dd>{onlyDate(detail.expires_at)}</dd>
                                   <dt>Batch</dt>
                                   <dd>{detail.batch || '—'}</dd>
                                   <dt>Note</dt>
                                   <dd>{detail.label || '—'}</dd>
                                   <dt>Created</dt>
                                   <dd>{when(detail.created_at)}</dd>
                              </dl>

                              <h3>Redemptions ({detail.redemptions.length})</h3>
                              {detail.redemptions.length === 0 ? (
                                   <p className="ac_page__muted">Not redeemed yet.</p>
                              ) : (
                                   <ul className="ac_page__redemptions">
                                        {detail.redemptions.map((r) => (
                                             <li key={r.id}>
                                                  <strong>{r.username}</strong>
                                                  <span>{r.email}</span>
                                                  <small>
                                                       {when(r.redeemed_at)}
                                                       {r.ip_address ? ` · ${r.ip_address}` : ''}
                                                  </small>
                                             </li>
                                        ))}
                                   </ul>
                              )}
                         </aside>
                    </div>
               )}
          </div>
     );
};

export default Access_Codes_Page;
