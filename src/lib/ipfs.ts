import { backendUrl } from "@/constants";

export interface UploadedNftAsset {
  imageUrl: string;
  mediaType: "image" | "video";
}

interface UploadMetadataOptions {
  mediaType?: "image" | "video";
}

export async function uploadToIPFS(
  file: File,
  name: string,
  _description: string,
  options?: UploadMetadataOptions,
): Promise<UploadedNftAsset> {
  if (!backendUrl) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL is not configured");
  }

  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", name);

    const response = await fetch(`${backendUrl.replace(/\/$/, "")}/api/nfts/upload-preview`, {
      method: "POST",
      body: formData,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
          data?.message ||
          "Failed to upload file to IPFS",
      );
    }

    return {
      imageUrl: data.asset.imageUrl,
      mediaType: data.asset.mediaType || options?.mediaType || (file.type.startsWith("video/") ? "video" : "image"),
    };
  } catch (error) {
    console.error("Error uploading to IPFS:", error);
    throw new Error(
      error instanceof Error ? error.message : "Failed to upload to IPFS",
    );
  }
}
