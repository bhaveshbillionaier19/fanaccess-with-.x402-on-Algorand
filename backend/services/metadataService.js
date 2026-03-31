import { env } from "../config/env.js";
import { encryptContentUrl } from "../utils/contentCipher.js";
import { HttpError } from "../utils/httpError.js";

const resolvePinataJwt = () =>
  env.PINATA_JWT || process.env.NEXT_PUBLIC_PINATA_JWT;

const getPinataJwt = () => {
  const jwt = resolvePinataJwt();

  if (!jwt) {
    throw new HttpError(500, "Pinata JWT is not configured on the backend.", {
      code: "MISSING_PINATA_JWT",
    });
  }

  return jwt;
};

const pinJsonToIpfs = async ({ content, name }) => {
  const jwt = getPinataJwt();

  const response = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      pinataContent: content,
      pinataMetadata: { name },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();

    throw new HttpError(502, "Failed to upload metadata to Pinata.", {
      code: "PINATA_UPLOAD_FAILED",
      details: {
        status: response.status,
        errorText,
      },
    });
  }

  const data = await response.json();

  return {
    ipfsHash: data.IpfsHash,
    tokenURI: `https://gateway.pinata.cloud/ipfs/${data.IpfsHash}`,
  };
};

const pinFileToIpfs = async ({ buffer, filename, contentType }) => {
  const jwt = getPinataJwt();
  const formData = new FormData();
  const blob = new Blob([buffer], {
    type: contentType || "application/octet-stream",
  });

  formData.append("file", blob, filename || "upload.bin");
  formData.append(
    "pinataMetadata",
    JSON.stringify({ name: filename || "upload.bin" }),
  );
  formData.append("pinataOptions", JSON.stringify({ cidVersion: 1 }));

  const response = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();

    throw new HttpError(502, "Failed to upload file to Pinata.", {
      code: "PINATA_FILE_UPLOAD_FAILED",
      details: {
        status: response.status,
        errorText,
      },
    });
  }

  const data = await response.json();

  return {
    ipfsHash: data.IpfsHash,
    imageUrl: `https://gateway.pinata.cloud/ipfs/${data.IpfsHash}`,
  };
};

const buildAssetMetadata = ({
  title,
  description,
  previewUrl,
  previewMediaType,
  directContentUrl,
  directContentMediaType,
  fullVideoUrl,
  priceMicroAlgos,
  creatorAddress,
}) => {
  const baseMetadata = {
    app: "fanaccess",
    schemaVersion: 1,
    collectionId: env.FANACCESS_COLLECTION_ID,
    name: title,
    description,
    image: previewUrl,
    previewUrl,
    previewMediaType,
    creatorAddress,
    access: {
      mode: "pay-per-view",
      amountMicroAlgos: priceMicroAlgos,
      network: "algorand-testnet",
    },
  };

  if (fullVideoUrl) {
    return {
      ...baseMetadata,
      contentMode: "one-time-video-link",
      contentMediaType: "external-video",
      lockedContent: {
        mode: "one-time-video-link",
        encryptedUrl: encryptContentUrl(fullVideoUrl),
      },
    };
  }

  return {
    ...baseMetadata,
    contentMode: "direct-asset",
    contentMediaType: directContentMediaType,
    contentUrl: directContentUrl,
  };
};

const publishAssetMetadata = async (params) =>
  pinJsonToIpfs({
    content: buildAssetMetadata(params),
    name: `${params.title}-metadata`,
  });

export { pinFileToIpfs, publishAssetMetadata };
