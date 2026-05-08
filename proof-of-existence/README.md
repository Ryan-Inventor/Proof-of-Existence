# Proof of Existence — Guide complet

## Objectif

Prouver qu'une image de surveillance a été prise à une date précise,
sans modification possible, grâce à la blockchain Ethereum.

---

## Installation (une seule fois)

### 1. Installer les dépendances Node.js (Hardhat)
```bash
cd proof-of-existence
npm install
```

### 2. Installer les dépendances Python (Flask)
```bash
pip install -r requirements.txt
```

---

## Configuration

### 3. Copier le fichier .env
```bash
copy .env.example .env
```

### 4. Remplir le fichier `.env`

**Obtenir votre clé privée MetaMask :**
MetaMask → cliquez sur votre compte → ⋮ → Détails du compte → Exporter la clé privée

**Obtenir des ETH Sepolia gratuits :**
https://faucets.chain.link/sepolia (connectez MetaMask)

```env
RPC_URL=https://rpc.sepolia.org
PRIVATE_KEY=0xVOTRE_CLE_PRIVEE
CONTRACT_ADDRESS=          ← laissez vide pour l'instant
```

---

## Déploiement du Smart Contract

### 5. Compiler le contrat
```bash
npm run compile
```

### 6. Déployer sur Sepolia
```bash
npm run deploy
```

Le script affiche l'adresse du contrat et met à jour `.env` automatiquement.
Vérifiez-le sur : https://sepolia.etherscan.io

---

## Lancer l'interface

### 7. Démarrer le serveur Flask
```bash
cd app
python app.py
```

### 8. Ouvrir l'interface
http://localhost:5000

---

## Utilisation

### Tamponner une image
1. Onglet **🕐 Tamponner**
2. Glissez votre image dans la zone
3. Vérifiez le hash SHA-256 affiché
4. Cliquez **Tamponner sur la Blockchain**
5. Attendez la confirmation (~15-30 secondes)
6. Cliquez le lien Etherscan pour voir la transaction

### Vérifier une image
1. Onglet **🔍 Vérifier**
2. Glissez la même image
3. Cliquez **Vérifier**
4. ✅ Si enregistrée : date et wallet affiché
5. ❌ Si modifiée ou non enregistrée : rejet

---

## Lancer les tests
```bash
npm test
```
Expected : 5 tests passés ✅

---

## Structure des fichiers

```
proof-of-existence/
├── contracts/Timestamping.sol   ← Smart contract Solidity
├── scripts/deploy.js            ← Déploiement Hardhat
├── test/Timestamping.test.js    ← Tests unitaires
├── app/
│   ├── app.py                   ← Backend Flask
│   ├── templates/index.html     ← Interface web
│   └── static/                  ← CSS + JS
├── abi/Timestamping.json        ← Généré après deploy
├── .env                         ← Vos clés (secret !)
└── requirements.txt
```
