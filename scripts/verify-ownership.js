import dotenv from "dotenv";
import algosdk from "algosdk";

dotenv.config({ path: ".env.local" });
dotenv.config();

const algodClient = new algosdk.Algodv2(
  process.env.ALGORAND_ALGOD_TOKEN || "",
  process.env.ALGORAND_ALGOD_URL || "https://testnet-api.algonode.cloud",
  "",
);

const [address, assetIdArg] = process.argv.slice(2);
const assetId = Number(assetIdArg);

if (!address || !assetId) {
  throw new Error("Usage: node scripts/verify-ownership.js <address> <assetId>");
}

async function main() {
  const account = await algodClient.accountInformation(address).do();
  const holding = (account.assets || []).find(
    (asset) => Number(asset.assetId) === assetId,
  );

  console.log("----------------------------------------------------");
  console.log(`Address: ${address}`);
  console.log(`Asset ID: ${assetId}`);
  console.log(`Owns Asset: ${Boolean(holding && Number(holding.amount) > 0)}`);
  console.log(`Amount: ${holding ? Number(holding.amount) : 0}`);
  console.log("----------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
