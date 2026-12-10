"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeSlashIcon,
  LockKeyIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  WarningIcon,
} from "@phosphor-icons/react/dist/ssr";

type Row = {
  id: string;
  service: string;
  url: string;
  username: string;
  twoFactor: string;
  owner: string;
  notes: string;
  updated: number;
  hasPassword: boolean;
};
type Draft = { id?: string; service: string; url: string; username: string; password: string; twoFactor: string; owner: string; notes: string; clearPassword: boolean };

const EMPTY: Draft = { service: "", url: "", username: "", password: "", twoFactor: "", owner: "", notes: "", clearPassword: false };
// A shown password hides itself again after this long.
const SHOWN_FOR = 30_000;

const send = (method: string, path: string, body?: unknown) =>
  fetch(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const pill =
  "inline-flex h-10 items-center gap-1.5 rounded-full border border-bark/25 px-4 text-sm font-semibold transition-[background-color,opacity,transform] duration-150 hover:bg-espresso/6 active:scale-[0.97] disabled:opacity-40";
const icon =
  "grid size-9 shrink-0 place-items-center rounded-full text-bark transition-[background-color,color,transform] duration-150 hover:bg-espresso/6 hover:text-espresso active:scale-95";
const field =
  "mt-1 h-11 w-full rounded-xl border border-bark/25 bg-bone px-3.5 text-base text-espresso outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-bark/45 focus:border-espresso focus:ring-2 focus:ring-clay/40";
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

/**
 * Tech logins: every account Malaadh uses, in one list. The list is stored encrypted.
 * Passwords never come with the list. Each is fetched on its own, only after the admin
 * password has been typed again, and hides itself after 30 seconds.
 */
export function AdminLogins() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ready, setReady] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<{ id: string; then: "show" | "copy" } | null>(null);
  const [copied, setCopied] = useState("");
  const timers = useRef<Record<string, number>>({});

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/admin/api/logins", { cache: "no-store" });
      const body = (await res.json()) as { ready?: boolean; logins?: Row[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Could not load the logins.");
      setReady(body.ready !== false);
      setRows(body.logins ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the logins.");
    }
  }, []);

  useEffect(() => {
    if (open && rows === null) load();
  }, [open, rows, load]);

  // Nothing revealed outlives the section being open.
  useEffect(() => {
    const t = timers.current;
    if (!open) {
      Object.values(t).forEach((id) => window.clearTimeout(id));
      setShown({});
      setAsking(null);
    }
  }, [open]);

  const hide = (id: string) => {
    window.clearTimeout(timers.current[id]);
    setShown((s) => {
      const next = { ...s };
      delete next[id];
      return next;
    });
  };

  const flash = (what: string) => {
    setCopied(what);
    window.setTimeout(() => setCopied((c) => (c === what ? "" : c)), 1500);
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(what);
    } catch {
      setError("Could not copy. Select the text and copy it instead.");
    }
  };

  /** Fetches one password. Returns null and asks for the admin password if it is needed. */
  const reveal = async (id: string, then: "show" | "copy", adminPassword?: string) => {
    setError("");
    const res = await send("POST", "/admin/api/logins/reveal", { id, ...(adminPassword === undefined ? {} : { adminPassword }) });
    const body = (await res.json().catch(() => ({}))) as { password?: string; locked?: boolean; error?: string };
    if (res.ok && typeof body.password === "string") {
      setAsking(null);
      if (then === "copy") await copy(body.password, `pw-${id}`);
      else {
        setShown((s) => ({ ...s, [id]: body.password as string }));
        window.clearTimeout(timers.current[id]);
        timers.current[id] = window.setTimeout(() => hide(id), SHOWN_FOR);
      }
      return true;
    }
    if (body.locked) {
      setAsking({ id, then });
      if (body.error) setError(body.error);
      return false;
    }
    setError(body.error ?? "Could not get that password.");
    return false;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    try {
      const { clearPassword, password, ...rest } = editing;
      const payload = { ...rest, ...(clearPassword ? { password: "" } : password ? { password } : {}) };
      const res = await send("POST", "/admin/api/logins", payload);
      const body = (await res.json()) as { logins?: Row[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Could not save.");
      setRows(body.logins ?? []);
      if (editing.id) hide(editing.id);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: Row) => {
    if (!window.confirm(`Delete the login for ${row.service}? Its saved password goes too, and this cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await send("DELETE", "/admin/api/logins", { id: row.id });
      const body = (await res.json()) as { logins?: Row[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Could not delete.");
      setRows(body.logins ?? []);
      hide(row.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    } finally {
      setBusy(false);
    }
  };

  const starters = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await send("POST", "/admin/api/logins", { starters: true });
      const body = (await res.json()) as { logins?: Row[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Could not add the list.");
      setRows(body.logins ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the list.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-10 rounded-3xl bg-sand-light p-6 ring-1 ring-bark/10 md:p-8">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start justify-between gap-4 text-left">
        <span>
          <span className="display flex items-center gap-2 text-4xl">
            <LockKeyIcon size={26} weight="bold" className="text-clay" /> Tech logins
          </span>
          <span className="mt-2 block max-w-[60ch] text-sm leading-relaxed text-bark">
            Every account Malaadh runs on, in one place. The list is stored encrypted. Passwords stay hidden until you type the admin password again.
          </span>
        </span>
        <CaretDownIcon size={20} weight="bold" className={`mt-3 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-6">
          {!ready ? (
            <p className="rounded-2xl bg-bone p-4 text-sm leading-relaxed text-bark ring-1 ring-bark/10">
              Not set up yet. Ask Sameer to run <code className="font-semibold text-espresso">pnpm admin:setup</code>. It adds the key the list is encrypted with.
            </p>
          ) : rows === null ? (
            <p className="text-sm text-bark">Loading…</p>
          ) : (
            <>
              {rows.length === 0 && !editing && (
                <div className="rounded-2xl bg-bone p-5 ring-1 ring-bark/10">
                  <p className="text-sm leading-relaxed text-bark">No logins yet. Start with the accounts a small nonprofit usually has, then fill each one in.</p>
                  <button type="button" disabled={busy} onClick={starters} className={`${pill} mt-4`}>
                    <PlusIcon size={16} weight="bold" /> Start with the usual list
                  </button>
                </div>
              )}

              {asking && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const input = (e.currentTarget.elements.namedItem("admin-password") as HTMLInputElement | null) ?? null;
                    const ok = await reveal(asking.id, asking.then, input?.value ?? "");
                    if (input) input.value = "";
                    if (ok) setAsking(null);
                  }}
                  className="mb-4 rounded-2xl bg-espresso p-4 text-sand-light"
                >
                  <label className="block text-sm font-semibold">
                    Type the admin password to see saved passwords for the next 5 minutes
                    <input
                      name="admin-password"
                      type="password"
                      autoComplete="current-password"
                      autoFocus
                      className="mt-2 h-11 w-full rounded-xl border border-sand/25 bg-sand-light/10 px-3.5 text-base text-sand-light outline-none focus:border-sand-light"
                    />
                  </label>
                  <div className="mt-3 flex gap-2">
                    <button type="submit" className="btn btn-on-dark h-10 px-5 text-sm">
                      Unlock
                    </button>
                    <button type="button" onClick={() => setAsking(null)} className="h-10 rounded-full px-4 text-sm font-semibold text-sand/80 hover:text-sand-light">
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <ul className="divide-y divide-bark/15 border-y border-bark/15">
                {rows.map((row) =>
                  editing?.id === row.id ? (
                    <li key={row.id} className="py-4">
                      <Editor draft={editing} hasPassword={row.hasPassword} busy={busy} onChange={setEditing} onSubmit={submit} onCancel={() => setEditing(null)} />
                    </li>
                  ) : (
                    <li key={row.id} className="py-4">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="display truncate text-2xl leading-tight">{row.service}</p>
                          {row.url && (
                            <a href={row.url} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1 truncate text-sm text-bark underline decoration-bark/30 underline-offset-2 hover:text-espresso">
                              <span className="truncate">{row.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
                              <ArrowSquareOutIcon size={13} weight="bold" className="shrink-0" />
                            </a>
                          )}
                        </div>
                        <button type="button" aria-label={`Edit ${row.service}`} disabled={busy} onClick={() => setEditing({ ...EMPTY, ...row, password: "", clearPassword: false })} className={icon}>
                          <PencilSimpleIcon size={17} weight="bold" />
                        </button>
                        <button type="button" aria-label={`Delete ${row.service}`} disabled={busy} onClick={() => remove(row)} className={icon}>
                          <TrashIcon size={17} weight="bold" />
                        </button>
                      </div>

                      <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-sm">
                        <dt className="font-semibold text-bark">Login</dt>
                        <dd className="flex min-w-0 items-center gap-1">
                          {row.username ? (
                            <>
                              <span className="truncate text-espresso">{row.username}</span>
                              <button type="button" aria-label={`Copy the ${row.service} login`} onClick={() => copy(row.username, `u-${row.id}`)} className={`${icon} size-7`}>
                                {copied === `u-${row.id}` ? <CheckIcon size={14} weight="bold" /> : <CopyIcon size={14} weight="bold" />}
                              </button>
                            </>
                          ) : (
                            <span className="text-bark/60">Not filled in</span>
                          )}
                        </dd>

                        <dt className="font-semibold text-bark">Password</dt>
                        <dd className="flex min-w-0 items-center gap-1">
                          {row.hasPassword ? (
                            <>
                              <span className="truncate font-mono text-espresso">{shown[row.id] ?? "••••••••••"}</span>
                              <button
                                type="button"
                                aria-label={shown[row.id] ? `Hide the ${row.service} password` : `Show the ${row.service} password`}
                                onClick={() => (shown[row.id] ? hide(row.id) : reveal(row.id, "show"))}
                                className={`${icon} size-7`}
                              >
                                {shown[row.id] ? <EyeSlashIcon size={14} weight="bold" /> : <EyeIcon size={14} weight="bold" />}
                              </button>
                              <button type="button" aria-label={`Copy the ${row.service} password`} onClick={() => reveal(row.id, "copy")} className={`${icon} size-7`}>
                                {copied === `pw-${row.id}` ? <CheckIcon size={14} weight="bold" /> : <CopyIcon size={14} weight="bold" />}
                              </button>
                            </>
                          ) : (
                            <span className="text-bark/60">Not saved here</span>
                          )}
                        </dd>

                        {row.twoFactor && (
                          <>
                            <dt className="font-semibold text-bark">Two-step</dt>
                            <dd className="text-espresso">{row.twoFactor}</dd>
                          </>
                        )}
                        {row.owner && (
                          <>
                            <dt className="font-semibold text-bark">Who has it</dt>
                            <dd className="text-espresso">{row.owner}</dd>
                          </>
                        )}
                        {row.notes && (
                          <>
                            <dt className="font-semibold text-bark">Notes</dt>
                            <dd className="whitespace-pre-line text-espresso">{row.notes}</dd>
                          </>
                        )}
                      </dl>
                      <p className="mt-2 text-xs text-bark/70">Updated {day(row.updated)}</p>
                    </li>
                  ),
                )}
                {editing && !editing.id && (
                  <li className="py-4">
                    <Editor draft={editing} hasPassword={false} busy={busy} onChange={setEditing} onSubmit={submit} onCancel={() => setEditing(null)} />
                  </li>
                )}
              </ul>

              {!editing && (
                <button type="button" disabled={busy} onClick={() => setEditing({ ...EMPTY })} className={`${pill} mt-4`}>
                  <PlusIcon size={16} weight="bold" /> Add a login
                </button>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="mt-4 flex items-start gap-2 text-sm font-semibold text-[#9a2f1f]">
              <WarningIcon size={18} weight="bold" className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Editor({
  draft,
  hasPassword,
  busy,
  onChange,
  onSubmit,
  onCancel,
}: {
  draft: Draft;
  hasPassword: boolean;
  busy: boolean;
  onChange: (d: Draft) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}) {
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => onChange({ ...draft, [k]: e.target.value });
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <label className="text-sm font-semibold text-bark">
        Service
        <input value={draft.service} onChange={set("service")} required maxLength={80} placeholder="GitHub" className={field} />
      </label>
      <label className="text-sm font-semibold text-bark">
        Sign-in page
        <input value={draft.url} onChange={set("url")} maxLength={300} inputMode="url" placeholder="https://github.com/login" className={field} />
      </label>
      <label className="text-sm font-semibold text-bark">
        Login (email or username)
        <input value={draft.username} onChange={set("username")} maxLength={200} autoComplete="off" className={field} />
      </label>
      <label className="text-sm font-semibold text-bark">
        Password
        <input
          type="password"
          value={draft.password}
          onChange={set("password")}
          maxLength={500}
          autoComplete="new-password"
          disabled={draft.clearPassword}
          placeholder={hasPassword ? "Leave empty to keep the saved one" : "Optional"}
          className={`${field} disabled:opacity-50`}
        />
      </label>
      {hasPassword && (
        <label className="flex items-center gap-2 text-sm text-bark">
          <input type="checkbox" checked={draft.clearPassword} onChange={(e) => onChange({ ...draft, clearPassword: e.target.checked, password: "" })} className="size-4 accent-espresso" />
          Remove the saved password
        </label>
      )}
      <label className="text-sm font-semibold text-bark">
        Two-step sign-in
        <input value={draft.twoFactor} onChange={set("twoFactor")} maxLength={120} placeholder="Code texted to Ryan's phone" className={field} />
      </label>
      <label className="text-sm font-semibold text-bark">
        Who has it
        <input value={draft.owner} onChange={set("owner")} maxLength={80} placeholder="Ryan, Sameer" className={field} />
      </label>
      <label className="text-sm font-semibold text-bark">
        Notes
        <textarea value={draft.notes} onChange={set("notes")} maxLength={1000} rows={2} className={`${field} h-auto py-2.5`} />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !draft.service.trim()} className="btn btn-primary h-11 px-5 text-sm disabled:opacity-50">
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="btn btn-secondary h-11 px-5 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
