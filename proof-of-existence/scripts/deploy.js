// scripts/deploy.js
// ─────────────────────────────────────────────────────────────────────────────
// Script de déploiement du contrat Timestamping sur la blockchain
// Exécuter avec : npx hardhat run scripts/deploy.js --network sepolia
// ─────────────────────────────────────────────────────────────────────────────

const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("\n" + "=".repeat(55));
  console.log("  🚀 Déploiement — Proof of Existence");
  console.log("=".repeat(55));

  // ── 1. Récupérer le compte déployeur ──────────────────────────
  // ethers.getSigners() lit la clé privée depuis hardhat.config.js → .env
  const [deployer] = await ethers.getSigners();
  console.log(`\n📦 Wallet déployeur : ${deployer.address}`);

  // Afficher le solde pour s'assurer qu'il y a assez d'ETH pour le gas
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`💰 Solde disponible : ${ethers.formatEther(balance)} ETH`);

  if (balance === 0n) {
    console.error("\n❌ Solde insuffisant ! Obtenez des ETH Sepolia gratuits sur :");
    console.error("   https://faucets.chain.link/sepolia");
    process.exit(1);
  }

  // ── 2. Compiler et déployer le contrat ────────────────────────
  console.log("\n⏳ Déploiement en cours...");
  const Timestamping = await ethers.getContractFactory("Timestamping");
  const contract = await Timestamping.deploy();

  // Attendre que la transaction de déploiement soit minée
  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  console.log(`\n✅ Contrat déployé avec succès !`);
  console.log(`📍 Adresse : ${contractAddress}`);
  console.log(`🔍 Etherscan : https://sepolia.etherscan.io/address/${contractAddress}`);

  // ── 3. Sauvegarder l'ABI pour le backend Python ───────────────
  // L'ABI (Application Binary Interface) décrit les fonctions du contrat
  // Le backend Python en a besoin pour savoir comment appeler stamp() et verify()
  const artifactPath = path.join(
    __dirname,
    "../artifacts/contracts/Timestamping.sol/Timestamping.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const abiDir = path.join(__dirname, "../abi");
  if (!fs.existsSync(abiDir)) fs.mkdirSync(abiDir);

  fs.writeFileSync(
    path.join(abiDir, "Timestamping.json"),
    JSON.stringify(artifact.abi, null, 2)
  );
  console.log(`\n📄 ABI sauvegardé → abi/Timestamping.json`);

  // ── 4. Mettre à jour le .env automatiquement ──────────────────
  const envPath = path.join(__dirname, "../.env");
  let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";

  if (envContent.includes("CONTRACT_ADDRESS=")) {
    envContent = envContent.replace(
      /CONTRACT_ADDRESS=.*/,
      `CONTRACT_ADDRESS=${contractAddress}`
    );
  } else {
    envContent += `\nCONTRACT_ADDRESS=${contractAddress}`;
  }
  fs.writeFileSync(envPath, envContent);
  console.log(`⚙️  CONTRACT_ADDRESS mis à jour dans .env`);

  console.log("\n" + "=".repeat(55));
  console.log("  🎉 Prêt ! Lancez l'interface avec :");
  console.log("     cd app && python app.py");
  console.log("=".repeat(55) + "\n");
}

main().catch((err) => {
  console.error("\n❌ Erreur :", err.message);
  process.exitCode = 1;
});
