import jsPDF from "jspdf";
import { supabase } from "@/integrations/supabase/client";

export interface CvProject {
  title: string;
  description?: string | null;
  link_url?: string | null;
}
export interface CvAchievement {
  title: string;
  issuer?: string | null;
  description?: string | null;
  date_awarded?: string | null;
}
export interface CvExperience {
  company: string;
  role: string;
  location?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
  description?: string | null;
}

export interface CvData {
  full_name: string;
  username: string;
  role_title?: string | null;
  bio?: string | null;
  tags?: string[] | null;
  items?: CvProject[];
  achievements?: CvAchievement[];
  experiences?: CvExperience[];
}

function fmtDate(d?: string | null) {
  if (!d) return "";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}

export function downloadCvPdf(cv: CvData) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const sectionTitle = (label: string) => {
    ensureSpace(36);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(label.toUpperCase(), margin, y);
    y += 6;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(15, 23, 42);
  doc.text(cv.full_name || cv.username, margin, y);
  y += 26;

  if (cv.role_title) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(71, 85, 105);
    doc.text(cv.role_title, margin, y);
    y += 18;
  }

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`portobank.app/u/${cv.username}`, margin, y);
  y += 18;

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  if (cv.bio) {
    sectionTitle("About");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    const bioLines = doc.splitTextToSize(cv.bio, maxWidth);
    ensureSpace(bioLines.length * 14);
    doc.text(bioLines, margin, y);
    y += bioLines.length * 14 + 14;
  }

  if (cv.tags && cv.tags.length > 0) {
    sectionTitle("Skills");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    const skillsText = cv.tags.join("  •  ");
    const lines = doc.splitTextToSize(skillsText, maxWidth);
    ensureSpace(lines.length * 14);
    doc.text(lines, margin, y);
    y += lines.length * 14 + 14;
  }

  if (cv.experiences && cv.experiences.length > 0) {
    sectionTitle("Work Experience");
    for (const e of cv.experiences) {
      ensureSpace(48);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(`${e.role} — ${e.company}`, margin, y);
      y += 14;

      const meta = [
        e.location,
        `${fmtDate(e.start_date)}${e.start_date || e.end_date ? " – " : ""}${e.is_current ? "Present" : fmtDate(e.end_date)}`,
      ]
        .filter(Boolean)
        .join("  •  ");
      if (meta) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text(meta, margin, y);
        y += 12;
      }
      if (e.description) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(71, 85, 105);
        const lines = doc.splitTextToSize(e.description, maxWidth);
        ensureSpace(lines.length * 12);
        doc.text(lines, margin, y);
        y += lines.length * 12;
      }
      y += 10;
    }
  }

  if (cv.items && cv.items.length > 0) {
    sectionTitle("Projects");
    for (const it of cv.items) {
      ensureSpace(40);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(it.title, margin, y);
      y += 14;

      if (it.description) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(71, 85, 105);
        const descLines = doc.splitTextToSize(it.description, maxWidth);
        ensureSpace(descLines.length * 12);
        doc.text(descLines, margin, y);
        y += descLines.length * 12 + 4;
      }

      if (it.link_url) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(37, 99, 235);
        doc.textWithLink(it.link_url, margin, y, { url: it.link_url });
        y += 12;
      }
      y += 8;
    }
  }

  if (cv.achievements && cv.achievements.length > 0) {
    sectionTitle("Achievements");
    for (const a of cv.achievements) {
      ensureSpace(36);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(a.title, margin, y);
      y += 14;

      const meta = [a.issuer, fmtDate(a.date_awarded)].filter(Boolean).join("  •  ");
      if (meta) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text(meta, margin, y);
        y += 12;
      }
      if (a.description) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(71, 85, 105);
        const lines = doc.splitTextToSize(a.description, maxWidth);
        ensureSpace(lines.length * 12);
        doc.text(lines, margin, y);
        y += lines.length * 12;
      }
      y += 8;
    }
  }

  const filename = `${(cv.full_name || cv.username).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-cv.pdf`;
  doc.save(filename);
}

/** Fetch full CV data for any username (respects RLS — only returns if profile is public or owner). */
export async function fetchCvDataByUsername(username: string): Promise<CvData | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, full_name, role_title, bio, tags")
    .eq("username", username)
    .maybeSingle();
  if (!profile) return null;

  const [itemsRes, achRes, expRes] = await Promise.all([
    supabase
      .from("portfolio_items")
      .select("title, description, link_url")
      .eq("user_id", profile.id)
      .order("position"),
    supabase
      .from("achievements")
      .select("title, issuer, description, date_awarded")
      .eq("user_id", profile.id)
      .order("date_awarded", { ascending: false }),
    supabase
      .from("work_experiences")
      .select("company, role, location, start_date, end_date, is_current, description")
      .eq("user_id", profile.id)
      .order("start_date", { ascending: false }),
  ]);

  return {
    full_name: profile.full_name,
    username: profile.username,
    role_title: profile.role_title,
    bio: profile.bio,
    tags: profile.tags,
    items: (itemsRes.data ?? []) as CvProject[],
    achievements: (achRes.data ?? []) as CvAchievement[],
    experiences: (expRes.data ?? []) as CvExperience[],
  };
}

export async function extractTextFromPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: buf }).promise;
  let text = "";
  const maxPages = Math.min(pdf.numPages, 20);
  for (let i = 1; i <= maxPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    text += pageText + "\n\n";
  }
  return text.trim();
}
