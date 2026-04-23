import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { SiteLayout, PageHeader } from "@/components/site/SiteLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, Eye, Heart, ExternalLink, Save, Upload, FileDown, FileUp, Loader2, Briefcase, Award } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { uploadProfileImage } from "@/lib/upload";
import { downloadCvPdf, extractTextFromPdf, fetchCvDataByUsername } from "@/lib/cv";
import { useServerFn } from "@tanstack/react-start";
import { parseCvText } from "@/utils/cv.functions";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — PortoBank" },
      { name: "description", content: "Manage your PortoBank portfolio." },
    ],
  }),
  component: DashboardPage,
});

interface Profile {
  id: string;
  username: string;
  full_name: string;
  role_title: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  tags: string[] | null;
  is_public: boolean;
}

interface Item {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  link_url: string | null;
}

function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const parseCv = useServerFn(parseCvText);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [likes, setLikes] = useState(0);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [importing, setImporting] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const cvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/login" });
  }, [authLoading, user, navigate]);

  async function loadAll(uid: string) {
    const [profRes, itemRes, likeRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("portfolio_items").select("id, title, description, image_url, link_url").eq("user_id", uid).order("position"),
      supabase.from("likes").select("user_id", { count: "exact", head: true }).eq("profile_id", uid),
    ]);
    setProfile(profRes.data as Profile | null);
    setTagInput(((profRes.data?.tags ?? []) as string[]).join(", "));
    setItems((itemRes.data ?? []) as Item[]);
    setLikes(likeRes.count ?? 0);
  }

  useEffect(() => {
    if (!user) return;
    loadAll(user.id);
  }, [user]);

  if (authLoading || !user) {
    return (
      <SiteLayout>
        <div className="container mx-auto py-24 text-center text-sm text-muted-foreground">Loading…</div>
      </SiteLayout>
    );
  }

  if (!profile) {
    return (
      <SiteLayout>
        <div className="container mx-auto py-24 text-center text-sm text-muted-foreground">Loading your profile…</div>
      </SiteLayout>
    );
  }

  async function saveProfile() {
    if (!profile) return;
    setSaving(true);
    const tags = tagInput.split(",").map((t) => t.trim()).filter(Boolean);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: profile.full_name,
        role_title: profile.role_title,
        bio: profile.bio,
        avatar_url: profile.avatar_url,
        cover_url: profile.cover_url,
        is_public: profile.is_public,
        tags,
      })
      .eq("id", profile.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Profile saved");
  }

  async function handleImageUpload(file: File, kind: "avatar" | "cover") {
    if (!user || !profile) return;
    const setBusy = kind === "avatar" ? setUploadingAvatar : setUploadingCover;
    setBusy(true);
    try {
      const url = await uploadProfileImage(user.id, file, kind);
      const patch = kind === "avatar" ? { avatar_url: url } : { cover_url: url };
      const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
      if (error) throw new Error(error.message);
      setProfile({ ...profile, ...patch });
      toast.success(`${kind === "avatar" ? "Avatar" : "Cover"} updated`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCvImport(file: File) {
    if (!user) return;
    setImporting(true);
    try {
      toast.info("Reading your CV…");
      const text = await extractTextFromPdf(file);
      if (!text || text.length < 30) throw new Error("Could not read text from this PDF");
      toast.info("AI is parsing your CV…");
      await parseCv({ data: { text } });
      await loadAll(user.id);
      toast.success("CV imported! Review and save your profile.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to import CV");
    } finally {
      setImporting(false);
      if (cvInputRef.current) cvInputRef.current.value = "";
    }
  }

  function handleExportCv() {
    if (!profile) return;
    downloadCvPdf({
      full_name: profile.full_name,
      username: profile.username,
      role_title: profile.role_title,
      bio: profile.bio,
      tags: profile.tags,
      items: items.map((i) => ({ title: i.title, description: i.description, link_url: i.link_url })),
    });
  }

  async function addItem() {
    if (!user) return;
    const { data, error } = await supabase
      .from("portfolio_items")
      .insert({ user_id: user.id, title: "Untitled project", position: items.length })
      .select("id, title, description, image_url, link_url")
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    setItems((arr) => [...arr, data as Item]);
  }

  async function updateItem(id: string, patch: Partial<Item>) {
    setItems((arr) => arr.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  async function persistItem(it: Item) {
    const { error } = await supabase
      .from("portfolio_items")
      .update({
        title: it.title,
        description: it.description,
        image_url: it.image_url,
        link_url: it.link_url,
      })
      .eq("id", it.id);
    if (error) toast.error(error.message);
    else toast.success("Project saved");
  }

  async function deleteItem(id: string) {
    const { error } = await supabase.from("portfolio_items").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setItems((arr) => arr.filter((i) => i.id !== id));
  }

  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Your space"
        title="Dashboard"
        description="Edit your profile, manage projects, and toggle visibility."
      />
      <section className="container mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Total likes" value={likes} icon={<Heart className="h-4 w-4" />} />
          <Stat label="Projects" value={items.length} icon={<Eye className="h-4 w-4" />} />
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <p className="text-sm text-muted-foreground">Public URL</p>
            <Link
              to="/u/$username"
              params={{ username: profile.username }}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              /u/{profile.username} <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* CV tools */}
        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-border bg-gradient-to-br from-primary/5 to-transparent p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">CV tools</p>
            <p className="text-xs text-muted-foreground">
              Import a PDF CV to auto-fill your profile, or export your portfolio as a downloadable CV.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={cvInputRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCvImport(f);
              }}
            />
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={importing}
              onClick={() => cvInputRef.current?.click()}
            >
              {importing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileUp className="mr-1.5 h-4 w-4" />}
              {importing ? "Importing…" : "Import CV (PDF)"}
            </Button>
            <Button onClick={handleExportCv} className="rounded-xl">
              <FileDown className="mr-1.5 h-4 w-4" /> Export CV PDF
            </Button>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <h2 className="text-lg font-semibold text-foreground">Your profile</h2>

          {/* Image uploads */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <ImageUploadField
              label="Avatar"
              previewUrl={profile.avatar_url}
              uploading={uploadingAvatar}
              fallback={initials(profile.full_name || profile.username)}
              shape="circle"
              inputRef={avatarInputRef}
              onPick={(f) => handleImageUpload(f, "avatar")}
              onRemove={async () => {
                const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", profile.id);
                if (error) toast.error(error.message);
                else setProfile({ ...profile, avatar_url: null });
              }}
            />
            <ImageUploadField
              label="Cover image"
              previewUrl={profile.cover_url}
              uploading={uploadingCover}
              shape="rect"
              inputRef={coverInputRef}
              onPick={(f) => handleImageUpload(f, "cover")}
              onRemove={async () => {
                const { error } = await supabase.from("profiles").update({ cover_url: null }).eq("id", profile.id);
                if (error) toast.error(error.message);
                else setProfile({ ...profile, cover_url: null });
              }}
            />
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <Input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} />
            </Field>
            <Field label="Role / profession">
              <Input
                value={profile.role_title ?? ""}
                onChange={(e) => setProfile({ ...profile, role_title: e.target.value })}
                placeholder="e.g. Product Designer"
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Bio">
                <Textarea
                  rows={4}
                  value={profile.bio ?? ""}
                  onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                  placeholder="Tell people what you do…"
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Skills / tags (comma-separated)">
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="UI/UX, Mobile, Design Systems"
                />
              </Field>
            </div>
            <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-border bg-surface p-4">
              <div>
                <p className="text-sm font-medium text-foreground">Public portfolio</p>
                <p className="text-xs text-muted-foreground">
                  When off, your portfolio is hidden from search and only you can view it.
                </p>
              </div>
              <Switch
                checked={profile.is_public}
                onCheckedChange={(v) => setProfile({ ...profile, is_public: v })}
              />
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <Button onClick={saveProfile} disabled={saving} className="rounded-xl">
              <Save className="mr-1.5 h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>

        <div className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Projects</h2>
            <Button onClick={addItem} className="rounded-xl">
              <Plus className="mr-1 h-4 w-4" /> Add project
            </Button>
          </div>

          {items.length === 0 ? (
            <div className="mt-4 grid place-items-center rounded-2xl border border-dashed border-border bg-surface p-12 text-center">
              <p className="text-sm text-muted-foreground">No projects yet. Add one or import a CV to populate.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {items.map((it) => (
                <div key={it.id} className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Title">
                      <Input value={it.title} onChange={(e) => updateItem(it.id, { title: e.target.value })} />
                    </Field>
                    <Field label="Link (optional)">
                      <Input
                        value={it.link_url ?? ""}
                        onChange={(e) => updateItem(it.id, { link_url: e.target.value })}
                        placeholder="https://…"
                      />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label="Image URL (optional)">
                        <Input
                          value={it.image_url ?? ""}
                          onChange={(e) => updateItem(it.id, { image_url: e.target.value })}
                          placeholder="https://…"
                        />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Description">
                        <Textarea
                          rows={2}
                          value={it.description ?? ""}
                          onChange={(e) => updateItem(it.id, { description: e.target.value })}
                        />
                      </Field>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between">
                    <Button variant="ghost" className="text-destructive" onClick={() => deleteItem(it.id)}>
                      <Trash2 className="mr-1 h-4 w-4" /> Delete
                    </Button>
                    <Button variant="outline" onClick={() => persistItem(it)} className="rounded-xl">
                      <Save className="mr-1 h-4 w-4" /> Save
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </SiteLayout>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className="text-muted-foreground">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ImageUploadField({
  label,
  previewUrl,
  uploading,
  fallback,
  shape,
  inputRef,
  onPick,
  onRemove,
}: {
  label: string;
  previewUrl: string | null;
  uploading: boolean;
  fallback?: string;
  shape: "circle" | "rect";
  inputRef: React.RefObject<HTMLInputElement | null>;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-3">
        <div
          className={`grid place-items-center overflow-hidden bg-muted text-sm font-semibold text-muted-foreground ${
            shape === "circle" ? "h-16 w-16 rounded-full" : "h-16 w-28 rounded-lg"
          }`}
        >
          {previewUrl ? (
            <img src={previewUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span>{fallback ?? "—"}</span>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPick(f);
            if (inputRef.current) inputRef.current.value = "";
          }}
        />
        <div className="flex flex-col gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
            {uploading ? "Uploading…" : "Upload"}
          </Button>
          {previewUrl && (
            <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="text-destructive">
              Remove
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
