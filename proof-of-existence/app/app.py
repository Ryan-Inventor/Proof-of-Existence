"""
app.py — Serveur Flask : Proof of Existence
============================================
Ce fichier est le backend Python. Il fait 3 choses :
  1. Sert la page HTML de l'interface visuelle
  2. Reçoit une image, calcule son SHA-256, l'envoie sur la blockchain
  3. Vérifie si un hash est déjà enregistré (lecture gratuite)

LANCER : python app.py
URL    : http://localhost:5000
"""

import os
import json
import hashlib
from datetime import datetime

from flask import Flask, request, jsonify, render_template
from web3 import Web3
from dotenv import load_dotenv

# ─────────────────────────────────────────────────────────────────────────────
# CHARGEMENT DE LA CONFIGURATION
# ─────────────────────────────────────────────────────────────────────────────

# Charger les variables depuis ../.env (un niveau au-dessus de app/)
load_dotenv(os.path.join(os.path.dirname(__file__), '..', '.env'))

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # Limite upload : 16 Mo

# Variables d'environnement (depuis .env)
RPC_URL          = os.getenv("RPC_URL", "https://rpc.sepolia.org")
PRIVATE_KEY      = os.getenv("PRIVATE_KEY", "")
CONTRACT_ADDRESS = os.getenv("CONTRACT_ADDRESS", "")

# ─────────────────────────────────────────────────────────────────────────────
# CONNEXION À LA BLOCKCHAIN
# ─────────────────────────────────────────────────────────────────────────────

# Web3.HTTPProvider envoie des requêtes JSON-RPC au nœud Ethereum
# C'est comme un "traducteur" entre Python et la blockchain
w3 = Web3(Web3.HTTPProvider(RPC_URL))

# Chemin vers l'ABI du contrat (généré après `npm run deploy`)
ABI_PATH = os.path.join(os.path.dirname(__file__), '..', 'abi', 'Timestamping.json')

contract = None  # Instance Python du smart contract
account  = None  # Wallet pour signer les transactions

# Charger le contrat uniquement si l'ABI et l'adresse sont disponibles
if os.path.exists(ABI_PATH) and CONTRACT_ADDRESS:
    with open(ABI_PATH) as f:
        abi = json.load(f)
    contract = w3.eth.contract(
        address=Web3.to_checksum_address(CONTRACT_ADDRESS),
        abi=abi
    )

# Charger le wallet si la clé privée est fournie
if PRIVATE_KEY and PRIVATE_KEY != "0xVOTRE_CLE_PRIVEE_ICI":
    account = w3.eth.account.from_key(PRIVATE_KEY)

# ─────────────────────────────────────────────────────────────────────────────
# FONCTIONS UTILITAIRES
# ─────────────────────────────────────────────────────────────────────────────

def hash_file(file_bytes: bytes) -> bytes:
    """
    Calcule l'empreinte SHA-256 d'un fichier.

    SHA-256 = Secure Hash Algorithm 256 bits
    Propriétés essentielles :
      - Déterministe : même fichier → toujours même hash
      - Avalanche    : 1 pixel modifié → hash complètement différent
      - Irréversible : impossible de retrouver le fichier depuis son hash
      - Collision-résistant : impossible de trouver 2 fichiers avec le même hash

    Retourne 32 bytes (256 bits) — format compatible bytes32 de Solidity.
    """
    return hashlib.sha256(file_bytes).digest()


def bytes_to_hex(b: bytes) -> str:
    """Convertit 32 bytes en string hexadécimal (ex: 0xa3f2bc1d...)"""
    return "0x" + b.hex()


def format_date(unix_ts: int) -> str:
    """Convertit un timestamp Unix en date lisible en français"""
    return datetime.fromtimestamp(unix_ts).strftime("%d/%m/%Y à %H:%M:%S")


def is_configured() -> bool:
    """Vérifie que le backend est prêt (contrat + wallet + connexion)"""
    return bool(contract and account and w3.is_connected())

# ─────────────────────────────────────────────────────────────────────────────
# ROUTES FLASK
# ─────────────────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    """Route principale → sert la page HTML de l'interface"""
    return render_template(
        "index.html",
        is_ready        = is_configured(),
        contract_address= CONTRACT_ADDRESS,
        wallet_address  = account.address if account else "",
        rpc_url         = RPC_URL,
    )

@app.route("/presentation")
def presentation():
    """Route pour la page de présentation technique détaillée"""
    return render_template("presentation.html")



@app.route("/status")
def status():
    """Vérifie l'état de la connexion — appelé par le JS au chargement"""
    return jsonify({
        "connected"       : w3.is_connected(),
        "contract_loaded" : contract is not None,
        "wallet_loaded"   : account is not None,
        "contract_address": CONTRACT_ADDRESS,
        "wallet_address"  : account.address if account else "",
        "network"         : "Sepolia Testnet",
    })


@app.route("/stamp", methods=["POST"])
def stamp():
    """
    TAMPONNER un fichier sur la blockchain.

    Flux :
      1. Recevoir le fichier via formulaire multipart
      2. Calculer son hash SHA-256 (32 bytes)
      3. Vérifier s'il existe déjà (évite de gaspiller du gas)
      4. Construire et signer la transaction
      5. Envoyer sur Sepolia et attendre la confirmation
      6. Retourner le hash de la transaction + lien Etherscan
    """
    if not is_configured():
        return jsonify({"error": "⚠️ Backend non configuré. Vérifiez votre .env"}), 503

    if "file" not in request.files:
        return jsonify({"error": "Aucun fichier reçu"}), 400

    file       = request.files["file"]
    file_bytes = file.read()

    if not file_bytes:
        return jsonify({"error": "Fichier vide"}), 400

    # ── Étape 1 : Calcul du SHA-256 ───────────────────────────────
    file_hash     = hash_file(file_bytes)
    file_hash_hex = bytes_to_hex(file_hash)

    try:
        # ── Étape 2 : Vérifier doublon (appel gratuit) ────────────
        already = contract.functions.exists(file_hash).call()
        if already:
            ts, owner = contract.functions.verify(file_hash).call()
            return jsonify({
                "error"    : "already_exists",
                "message"  : "Ce fichier est déjà enregistré !",
                "hash"     : file_hash_hex,
                "timestamp": format_date(ts),
                "owner"    : owner,
            }), 409

        # ── Étape 3 : Construire la transaction ───────────────────
        # build_transaction() prépare la tx sans l'envoyer
        tx = contract.functions.stamp(file_hash).build_transaction({
            "from"    : account.address,
            "nonce"   : w3.eth.get_transaction_count(account.address),
            "gas"     : 100_000,          # Limite de gas (unités de calcul)
            "gasPrice": w3.eth.gas_price, # Prix du gas actuel du réseau
        })

        # ── Étape 4 : Signer avec la clé privée ───────────────────
        # La signature prouve cryptographiquement que c'est notre wallet
        signed_tx = account.sign_transaction(tx)

        # ── Étape 5 : Envoyer et attendre la confirmation ─────────
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

        return jsonify({
            "success"      : True,
            "hash"         : file_hash_hex,
            "filename"     : file.filename,
            "tx_hash"      : tx_hash.hex(),
            "etherscan_url": f"https://sepolia.etherscan.io/tx/{tx_hash.hex()}",
            "block"        : receipt.blockNumber,
            "gas_used"     : receipt.gasUsed,
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/verify", methods=["POST"])
def verify():
    """
    VÉRIFIER si un fichier a déjà été tamponné.

    Accepte :
      - Un fichier image (calcule automatiquement son hash)
      - Un hash hexadécimal direct (champ 'hash' en JSON)

    C'est un appel de LECTURE : aucun gas nécessaire, instantané.
    """
    if not contract:
        return jsonify({"error": "Contrat non chargé. Vérifiez .env"}), 503

    file_hash_bytes = None
    file_hash_hex   = ""

    # Option A : hash texte fourni directement
    if request.is_json and "hash" in request.json:
        h = request.json["hash"].strip().lstrip("0x")
        try:
            file_hash_bytes = bytes.fromhex(h)
            file_hash_hex   = "0x" + h
        except ValueError:
            return jsonify({"error": "Hash hexadécimal invalide"}), 400

    # Option B : fichier image uploadé
    elif "file" in request.files:
        file_bytes      = request.files["file"].read()
        file_hash_bytes = hash_file(file_bytes)
        file_hash_hex   = bytes_to_hex(file_hash_bytes)

    else:
        return jsonify({"error": "Fournir un fichier ou un hash"}), 400

    try:
        # Appel de lecture sur le contrat — gratuit, pas de transaction
        timestamp_unix, owner = contract.functions.verify(file_hash_bytes).call()

        if timestamp_unix == 0:
            return jsonify({
                "exists" : False,
                "hash"   : file_hash_hex,
                "message": "❌ Ce fichier n'est pas enregistré sur la blockchain",
            })

        return jsonify({
            "exists"       : True,
            "hash"         : file_hash_hex,
            "timestamp"    : format_date(timestamp_unix),
            "timestamp_unix": timestamp_unix,
            "owner"        : owner,
            "etherscan_url": f"https://sepolia.etherscan.io/address/{CONTRACT_ADDRESS}",
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────────────────────────────────────
# DÉMARRAGE DU SERVEUR
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import sys
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

    print("\n" + "=" * 55)
    print("  [PROOF OF EXISTENCE] Demarrage")
    print("=" * 55)
    print(f"  Blockchain : {'[OK] Connecte a Sepolia' if w3.is_connected() else '[ERREUR] Non connecte'}")
    print(f"  Contrat    : {'[OK] Charge' if contract else '[!] Manquant - deployez dabord'}")
    print(f"  Wallet     : {'[OK] ' + account.address if account else '[!] Cle privee manquante'}")
    print("=" * 55)
    print("  Interface  : http://localhost:5000")
    print("=" * 55 + "\n")
    app.run(debug=True, port=5000)
