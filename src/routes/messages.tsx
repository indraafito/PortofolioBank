import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SiteLayout, PageHeader } from "@/components/site/SiteLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { ensureKeypair, encryptMessage, decryptEnvelope, getPrivateKey } from "@/lib/crypto";
import { Send, Lock, ShieldCheck, Loader2 } from "lucide-react";
import { initialsOf } from "@/components/site/PortfolioCard";

export const Route = createFileRoute("/messages")({
  validateSearch: (search: Record<string, unknown>): { to?: string } => ({
    to: typeof search.to === "string" ? search.to : undefined,
  }),
  head: () => ({ meta: [{ title: "Messages — PortoBank" }] }),
  component: MessagesPage,
});

interface ProfileLite {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  public_key: string | null;
}

interface DbMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  ciphertext_for_sender: string;
  ciphertext_for_recipient: string;
  created_at: string;
  read_at: string | null;
}

interface DecodedMessage {
  id: string;
  fromMe: boolean;
  text: string;
  created_at: string;
}

function MessagesPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { to: initialTo } = Route.useSearch();
  const [keyReady, setKeyReady] = useState(false);
  const [me, setMe] = useState<ProfileLite | null>(null);
  const [contacts, setContacts] = useState<ProfileLite[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialTo ?? null);
  const [active, setActive] = useState<ProfileLite | null>(null);
  const [messages, setMessages] = useState<DecodedMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/login" });
  }, [authLoading, user, navigate]);

  // Init keypair + publish public key
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const { publicKeyJwk } = await ensureKeypair();
        const { data: prof } = await supabase
          .from("profiles")
          .select("id, username, full_name, avatar_url, public_key")
          .eq("id", user.id)
          .single();
        setMe(prof as ProfileLite);
        if (prof && prof.public_key !== publicKeyJwk) {
          await supabase.from("profiles").update({ public_key: publicKeyJwk }).eq("id", user.id);
        }
        setKeyReady(true);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to initialize encryption");
      }
    })();
  }, [user]);

  // Load contacts (people I've messaged or who messaged me)
  async function loadContacts() {
    if (!user) return;
    const { data: msgs } = await supabase
      .from("messages")
      .select("sender_id, recipient_id, created_at")
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(200);
    const ids = new Set<string>();
    for (const m of msgs ?? []) {
      ids.add(m.sender_id === user.id ? m.recipient_id : m.sender_id);
    }
    if (initialTo && initialTo !== user.id) ids.add(initialTo);
    if (ids.size === 0) {
      setContacts([]);
      return;
    }
    const { data: profs } = await supabase
      .from("profiles")
      .select("id, username, full_name, avatar_url, public_key")
      .in("id", Array.from(ids));
    setContacts((profs ?? []) as ProfileLite[]);
  }

  useEffect(() => {
    if (keyReady && user) loadContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyReady, user]);

  // Resolve active contact
  useEffect(() => {
    if (!activeId) {
      setActive(null);
      return;
    }
    const found = contacts.find((c) => c.id === activeId);
    if (found) {
      setActive(found);
    } else {
      supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url, public_key")
        .eq("id", activeId)
        .maybeSingle()
        .then(({ data }) => data && setActive(data as ProfileLite));
    }
  }, [activeId, contacts]);

  // Load + decrypt messages for the active conversation
  useEffect(() => {
    if (!user || !activeId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .or(
          `and(sender_id.eq.${user.id},recipient_id.eq.${activeId}),and(sender_id.eq.${activeId},recipient_id.eq.${user.id})`,
        )
        .order("created_at", { ascending: true })
        .limit(500);

      const decoded = await decodeAll((data ?? []) as DbMessage[], user.id);
      if (!cancelled) setMessages(decoded);
    })();

    const channel = supabase
      .channel(`msgs-${user.id}-${activeId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        async (payload) => {
          const m = payload.new as DbMessage;
          const involves =
            (m.sender_id === user.id && m.recipient_id === activeId) ||
            (m.sender_id === activeId && m.recipient_id === user.id);
          if (!involves) return;
          const decoded = await decodeAll([m], user.id);
          setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, ...decoded]));
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [user, activeId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  async function decodeAll(rows: DbMessage[], myId: string): Promise<DecodedMessage[]> {
    try {
      await getPrivateKey();
    } catch {
      return rows.map((m) => ({
        id: m.id,
        fromMe: m.sender_id === myId,
        text: "[Cannot decrypt — private key missing on this device]",
        created_at: m.created_at,
      }));
    }
    const out: DecodedMessage[] = [];
    for (const m of rows) {
      const fromMe = m.sender_id === myId;
      const env = fromMe ? m.ciphertext_for_sender : m.ciphertext_for_recipient;
      try {
        const text = await decryptEnvelope(env);
        out.push({ id: m.id, fromMe, text, created_at: m.created_at });
      } catch {
        out.push({ id: m.id, fromMe, text: "[Decryption failed]", created_at: m.created_at });
      }
    }
    return out;
  }

  async function send() {
    if (!user || !me || !active || !draft.trim()) return;
    if (!active.public_key) {
      toast.error("Recipient hasn't set up encryption yet. Ask them to open Messages first.");
      return;
    }
    if (!me.public_key) {
      toast.error("Your encryption key isn't ready.");
      return;
    }
    setSending(true);
    try {
      const env = await encryptMessage(draft.trim(), active.public_key, me.public_key);
      const { error } = await supabase.from("messages").insert({
        sender_id: user.id,
        recipient_id: active.id,
        ciphertext_for_sender: env.ciphertext_for_sender,
        ciphertext_for_recipient: env.ciphertext_for_recipient,
      });
      if (error) throw new Error(error.message);
      setDraft("");
      // ensure contact appears
      if (!contacts.some((c) => c.id === active.id)) {
        setContacts((c) => [active, ...c]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send");
    } finally {
      setSending(false);
    }
  }

  if (authLoading || !user) {
    return (
      <SiteLayout>
        <div className="container mx-auto py-24 text-center text-sm text-muted-foreground">Loading…</div>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Private"
        title="Messages"
        description="End-to-end encrypted using your browser. The server can't read your conversations."
      />
      <section className="container mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!keyReady ? (
          <div className="grid place-items-center rounded-2xl border border-border bg-card p-12 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">Setting up encryption…</p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <aside className="rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-soft)]">
              <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Conversations
              </p>
              {contacts.length === 0 ? (
                <p className="px-2 py-6 text-xs text-muted-foreground">
                  No conversations yet. Visit a profile and tap "Message" to start.
                </p>
              ) : (
                <ul className="space-y-1">
                  {contacts.map((c) => (
                    <li key={c.id}>
                      <button
                        onClick={() => setActiveId(c.id)}
                        className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors ${
                          activeId === c.id ? "bg-secondary" : "hover:bg-secondary/60"
                        }`}
                      >
                        <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-semibold text-primary">
                          {c.avatar_url ? (
                            <img src={c.avatar_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            initialsOf(c.full_name || c.username)
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground">{c.full_name}</span>
                          <span className="block truncate text-xs text-muted-foreground">@{c.username}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>

            <div className="flex h-[70vh] flex-col rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
              {!active ? (
                <div className="grid flex-1 place-items-center text-center">
                  <div>
                    <ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" />
                    <p className="mt-3 text-sm text-muted-foreground">Select a conversation to begin.</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 border-b border-border px-5 py-3">
                    <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-primary-soft text-xs font-semibold text-primary">
                      {active.avatar_url ? (
                        <img src={active.avatar_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        initialsOf(active.full_name || active.username)
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{active.full_name}</p>
                      <p className="truncate text-xs text-muted-foreground">@{active.username}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Lock className="h-3.5 w-3.5" /> E2E encrypted
                    </span>
                  </div>

                  <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
                    {messages.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        No messages yet. Say hi 👋
                      </p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className={`flex ${m.fromMe ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                              m.fromMe
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-secondary-foreground"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{m.text}</p>
                            <p className={`mt-1 text-[10px] ${m.fromMe ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                              {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      send();
                    }}
                    className="flex items-end gap-2 border-t border-border p-3"
                  >
                    <Textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          send();
                        }
                      }}
                      placeholder={active.public_key ? "Type an encrypted message…" : "Recipient hasn't enabled encryption yet."}
                      className="min-h-10 flex-1 resize-none rounded-xl"
                      rows={1}
                      disabled={!active.public_key}
                    />
                    <Button type="submit" disabled={sending || !draft.trim() || !active.public_key} className="rounded-xl">
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </SiteLayout>
  );
}
