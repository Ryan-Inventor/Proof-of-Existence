// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title  Timestamping — Proof of Existence
 * @notice Ce contrat permet de prouver qu'un fichier (photo, document...)
 *         existait à une date précise, sans stocker le fichier lui-même.
 *
 * PRINCIPE :
 *   1. On calcule le SHA-256 du fichier (côté Python) → 32 octets uniques
 *   2. On envoie UNIQUEMENT ce hash à ce contrat
 *   3. La blockchain enregistre : hash + heure + wallet de l'expéditeur
 *   4. Ces données sont IMMUABLES : personne ne peut les modifier ou supprimer
 *
 * VÉRIFICATION :
 *   - Recalculer le SHA-256 du fichier original
 *   - Si le hash correspond → le fichier est authentique et sa date est prouvée
 */
contract Timestamping {

    // ─────────────────────────────────────────────
    // DONNÉES STOCKÉES SUR LA BLOCKCHAIN
    // ─────────────────────────────────────────────

    /// @dev hash (bytes32) → timestamp Unix (secondes depuis 01/01/1970)
    ///      Exemple : 1746375960 = 04/05/2026 17:26:00
    mapping(bytes32 => uint256) public timestamps;

    /// @dev hash (bytes32) → adresse du wallet qui a envoyé la preuve
    mapping(bytes32 => address) public owners;

    // ─────────────────────────────────────────────
    // ÉVÉNEMENTS (visibles sur Etherscan)
    // ─────────────────────────────────────────────

    /// @notice Émis à chaque nouveau tampon — lisible publiquement sur Etherscan
    event HashStamped(
        bytes32 indexed fileHash,  // empreinte SHA-256 du fichier
        address indexed owner,     // wallet qui a fait la preuve
        uint256 timestamp          // date/heure de la preuve (Unix)
    );

    // ─────────────────────────────────────────────
    // FONCTIONS D'ÉCRITURE (coûtent du gas)
    // ─────────────────────────────────────────────

    /**
     * @notice Enregistre la preuve d'existence d'un fichier
     * @param  _fileHash  Le SHA-256 du fichier encodé en bytes32
     *
     * Cette fonction :
     *   - Vérifie que le hash n'a jamais été soumis avant (anti-doublon)
     *   - Enregistre block.timestamp (heure du bloc, fournie par le réseau)
     *   - Enregistre msg.sender (adresse de celui qui appelle la fonction)
     *   - Émet un événement HashStamped pour la traçabilité Etherscan
     */
    function stamp(bytes32 _fileHash) external {
        // Empêcher d'écraser une preuve existante
        require(
            timestamps[_fileHash] == 0,
            "Ce fichier est deja enregistre sur la blockchain"
        );

        // block.timestamp = heure du bloc fournie par les mineurs/validateurs
        // C'est infalsifiable : si on tente de mentir sur l'heure, le réseau rejette le bloc
        timestamps[_fileHash] = block.timestamp;

        // msg.sender = adresse Ethereum de l'appelant (prouvée par signature cryptographique)
        owners[_fileHash] = msg.sender;

        // Émettre l'événement pour l'indexation Etherscan
        emit HashStamped(_fileHash, msg.sender, block.timestamp);
    }

    // ─────────────────────────────────────────────
    // FONCTIONS DE LECTURE (gratuites, pas de gas)
    // ─────────────────────────────────────────────

    /**
     * @notice Vérifie l'existence d'un hash et retourne ses informations
     * @param  _fileHash  Le SHA-256 du fichier à vérifier
     * @return timestamp  Heure d'enregistrement en Unix (0 = non enregistré)
     * @return owner      Adresse du stampeur (address(0) = non enregistré)
     */
    function verify(bytes32 _fileHash)
        external
        view
        returns (uint256 timestamp, address owner)
    {
        return (timestamps[_fileHash], owners[_fileHash]);
    }

    /**
     * @notice Vérifie rapidement si un hash existe déjà
     * @param  _fileHash  Le SHA-256 du fichier
     * @return bool       true = enregistré, false = inconnu
     */
    function exists(bytes32 _fileHash) external view returns (bool) {
        return timestamps[_fileHash] != 0;
    }
}
