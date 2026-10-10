import { randomUUID } from "node:crypto";
import { Storage, type File } from "@google-cloud/storage";

const SIDECAR = "http://127.0.0.1:1106";
const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${SIDECAR}/token`,
    type: "external_account",
    credential_source: {
      url: `${SIDECAR}/credential`,
      format: { type: "json", subject_token_field_name: "access_token" },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

function splitObjectPath(rawPath: string) {
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const [, bucketName, ...objectParts] = path.split("/");
  if (!bucketName || objectParts.length === 0) {
    throw new Error("Invalid private object path.");
  }
  return { bucketName, objectName: objectParts.join("/") };
}

function privateDir() {
  const value = process.env.PRIVATE_OBJECT_DIR;
  if (!value) throw new Error("Private object storage is not configured.");
  return value.replace(/\/$/, "");
}

async function signPutUrl(bucketName: string, objectName: string) {
  const response = await fetch(`${SIDECAR}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucketName,
      object_name: objectName,
      method: "PUT",
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Could not sign upload URL (${response.status}).`);
  const data = (await response.json()) as { signed_url?: string };
  if (!data.signed_url) throw new Error("Upload URL was not returned.");
  return data.signed_url;
}

export async function createPrivateUploadUrl() {
  const objectName = `uploads/${randomUUID()}`;
  const { bucketName } = splitObjectPath(`${privateDir()}/${objectName}`);
  const uploadURL = await signPutUrl(bucketName, objectName);
  return { uploadURL, objectPath: `/objects/${objectName}` };
}

export async function getPrivateObjectFile(objectPath: string): Promise<File> {
  if (!objectPath.startsWith("/objects/uploads/")) {
    throw new Error("Invalid attachment path.");
  }
  const objectName = objectPath.slice("/objects/".length);
  const directory = privateDir();
  const fullPath = `${directory}/${objectName}`;
  const { bucketName, objectName: storageName } = splitObjectPath(fullPath);
  const file = storage.bucket(bucketName).file(storageName);
  const [exists] = await file.exists();
  if (!exists) throw new Error("Object not found.");
  return file;
}
