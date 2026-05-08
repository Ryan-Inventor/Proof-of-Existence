// test/Timestamping.test.js
// ─────────────────────────────────────────────────────────────────────────────
// Tests unitaires du smart contract — exécuter avec : npx hardhat test
// Hardhat déploie le contrat sur un réseau local virtuel pour chaque test
// ─────────────────────────────────────────────────────────────────────────────

const { expect } = require("chai");
const { ethers }  = require("hardhat");

describe("Timestamping — Tests unitaires", function () {

  let contract; // Instance du contrat déployé
  let owner;    // Compte de test (simulé par Hardhat)

  // Avant chaque test : déployer une instance fraîche (état vide)
  beforeEach(async function () {
    [owner] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("Timestamping");
    contract = await Factory.deploy();
  });

  // ── TEST 1 ──────────────────────────────────────────────────────
  it("✅ stamp() enregistre un nouveau hash avec succès", async function () {
    // Simuler le hash SHA-256 d'une image (bytes32)
    const fakeHash = ethers.keccak256(ethers.toUtf8Bytes("surveillance.jpg"));

    // Avant stamp() : le hash ne doit pas exister
    expect(await contract.exists(fakeHash)).to.equal(false);

    // Appeler stamp() → doit réussir sans erreur
    await contract.stamp(fakeHash);

    // Après stamp() : le hash doit être enregistré
    expect(await contract.exists(fakeHash)).to.equal(true);
  });

  // ── TEST 2 ──────────────────────────────────────────────────────
  it("❌ stamp() refuse d'enregistrer le même hash deux fois", async function () {
    const fakeHash = ethers.keccak256(ethers.toUtf8Bytes("surveillance.jpg"));

    // Premier appel → OK
    await contract.stamp(fakeHash);

    // Deuxième appel du même hash → doit échouer avec le message d'erreur
    await expect(contract.stamp(fakeHash))
      .to.be.revertedWith("Ce fichier est deja enregistre sur la blockchain");
  });

  // ── TEST 3 ──────────────────────────────────────────────────────
  it("✅ verify() retourne le bon timestamp et le bon owner", async function () {
    const fakeHash = ethers.keccak256(ethers.toUtf8Bytes("surveillance.jpg"));

    // Enregistrer le hash
    await contract.stamp(fakeHash);

    // Vérifier les données retournées
    const [timestamp, ownerAddr] = await contract.verify(fakeHash);

    // Le timestamp doit être supérieur à 0 (un vrai moment dans le temps)
    expect(timestamp).to.be.gt(0n);

    // L'adresse owner doit correspondre au wallet qui a appelé stamp()
    expect(ownerAddr).to.equal(owner.address);
  });

  // ── TEST 4 ──────────────────────────────────────────────────────
  it("✅ exists() retourne false pour un hash jamais enregistré", async function () {
    const unknownHash = ethers.keccak256(ethers.toUtf8Bytes("inconnu.jpg"));

    // Ce hash n'a jamais été soumis → doit retourner false
    expect(await contract.exists(unknownHash)).to.equal(false);
  });

  // ── TEST 5 ──────────────────────────────────────────────────────
  it("✅ HashStamped event est émis lors d'un stamp()", async function () {
    const fakeHash = ethers.keccak256(ethers.toUtf8Bytes("surveillance.jpg"));

    // Vérifier que l'event HashStamped est bien émis avec les bons paramètres
    await expect(contract.stamp(fakeHash))
      .to.emit(contract, "HashStamped")
      .withArgs(fakeHash, owner.address, await ethers.provider
        .getBlock("latest")
        .then(b => b.timestamp + 1)); // +1 car le bloc suivant
  });
});
