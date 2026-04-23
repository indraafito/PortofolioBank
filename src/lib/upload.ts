import { supabase } from "@/integrations/supabase/client";

export async function uploadProfileImage(
  userId: string,
  file: File,
  kind: "avatar" | "cover",
): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please select an image file");
  if (file.size > 5 * 1024 * 1024) throw new Error("Image must be smaller than 5MB");

  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${userId}/${kind}-${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from("avatars").upload(path, file, {
    upsert: true,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}
