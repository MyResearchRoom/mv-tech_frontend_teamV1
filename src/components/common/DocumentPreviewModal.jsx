import { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import * as XLSX from 'xlsx';
import { Download, X } from 'lucide-react';

const MAX_ROWS = 1000;

export default function DocumentPreviewModal({ preview, onClose, onDownload }) {
  const docxRef = useRef(null);
  const [sheets, setSheets] = useState([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!preview) return;
    let cancelled = false;

    const load = async () => {
      setError('');
      setSheets([]);
      setActiveSheet(0);
      setText('');
      setBusy(true);

      try {
        if (preview.kind === 'docx' && docxRef.current) {
          docxRef.current.innerHTML = '';
          await renderAsync(preview.blob, docxRef.current, undefined, { inWrapper: true });
        }

        if (preview.kind === 'sheet') {
          const wb = XLSX.read(await preview.blob.arrayBuffer(), { type: 'array' });
          const parsed = wb.SheetNames.map((name) => ({
            name,
            rows: XLSX.utils.sheet_to_json(wb.Sheets[name], {
              header: 1,
              defval: '',
              blankrows: false,
            }),
          }));
          if (!cancelled) setSheets(parsed);
        }

        if (preview.kind === 'text') {
          const content = await preview.blob.text();
          if (!cancelled) setText(content);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setError('Unable to preview this file. Please download it instead.');
      } finally {
        if (!cancelled) setBusy(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [preview]);

  if (!preview) return null;

  const currentSheet = sheets[activeSheet];
  const visibleRows = currentSheet?.rows.slice(0, MAX_ROWS) ?? [];

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-2 sm:p-6">
      <div className="flex h-full max-h-[92vh] w-full max-w-6xl flex-col rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="truncate text-base font-semibold" title={preview.fileName}>
            {preview.fileName || 'Document preview'}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm hover:bg-slate-50"
            >
              <Download className="h-4 w-4" /> Download
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 hover:bg-slate-100"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-auto bg-slate-100">
          {busy && <p className="p-4 text-sm text-slate-500">Loading preview...</p>}
          {error && <p className="p-4 text-sm text-red-600">{error}</p>}

          {preview.kind === 'pdf' && (
            <iframe title="PDF preview" src={preview.url} className="h-full w-full border-0" />
          )}

          {preview.kind === 'image' && (
            <div className="flex h-full items-center justify-center p-4">
              <img src={preview.url} alt={preview.fileName} className="max-h-full max-w-full object-contain" />
            </div>
          )}

          {preview.kind === 'text' && (
            <pre className="whitespace-pre-wrap break-words p-4 text-sm">{text}</pre>
          )}

          {/* Always mounted so the ref exists when docx-preview renders */}
          <div ref={docxRef} className={preview.kind === 'docx' ? 'p-2' : 'hidden'} />

          {preview.kind === 'sheet' && currentSheet && (
            <div className="flex h-full flex-col bg-white">
              <div className="flex-1 overflow-auto">
                <table className="min-w-full border-collapse text-sm">
                  <tbody>
                    {visibleRows.map((row, r) => (
                      <tr key={r} className={r === 0 ? 'bg-slate-100 font-semibold' : ''}>
                        {row.map((cell, c) => (
                          <td key={c} className="whitespace-nowrap border border-slate-200 px-2 py-1">
                            {String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {currentSheet.rows.length > MAX_ROWS && (
                  <p className="p-2 text-xs text-slate-500">
                    Showing first {MAX_ROWS} of {currentSheet.rows.length} rows. Download to see all.
                  </p>
                )}
              </div>

              {sheets.length > 1 && (
                <div className="flex gap-1 overflow-x-auto border-t bg-slate-50 p-1">
                  {sheets.map((s, i) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setActiveSheet(i)}
                      className={`whitespace-nowrap rounded px-3 py-1 text-xs ${
                        i === activeSheet ? 'bg-brand-600 text-white' : 'hover:bg-slate-200'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}