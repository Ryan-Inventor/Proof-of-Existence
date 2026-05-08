// hardhat.config.js
// ─────────────────────────────────────────────────────────────────────────────
// Configuration de Hardhat : le framework de développement pour smart contracts
// Il gère : compilation Solidity, tests, déploiement sur différents réseaux
// ─────────────────────────────────────────────────────────────────────────────

require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config(); // Charge automatiquement les variables du fichier .env

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  // ── Compilateur Solidity ─────────────────────────────────────────
  solidity: {
    version: "0.8.19",
    settings: {
      optimizer: { enabled: true, runs: 200 }, // Réduit la taille du bytecode
    },
  },

  // ── Réseaux disponibles ──────────────────────────────────────────
  networks: {

    // Réseau local virtuel — pour les tests (gratuit, instantané)
    hardhat: {},

    // Sepolia — réseau de test officiel Ethereum
    // ETH gratuit via : https://faucets.chain.link/sepolia
    sepolia: {
      // URL du nœud RPC (Infura, Alchemy, ou nœud public)
      url: process.env.RPC_URL || "https://rpc.sepolia.org",

      // Tableau des clés privées des wallets autorisés à déployer
      // ⚠️ Ne jamais écrire la clé ici ! Toujours utiliser .env
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
    },
  },
};
