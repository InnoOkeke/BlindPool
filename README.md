# BlindPool — Sniper-Proof Confidential Token Launchpad on BNB Chain

**Launch and buy tokens on BNB Chain without snipers, front-runners, or wallet-tracking copy-traders.**

BlindPool combines **Zama Fully Homomorphic Encryption (FHEVM)** with **Flap Pool Launch (`lf-v1`)** on BNB Smart Chain Testnet so every bid stays encrypted onchain until the launch window closes—then clears fairly at one uniform price, launches real burned-LP DEX liquidity through Flap's Direct Launch Portal, refunds unused BNB privately, and lets winners claim tokens to any fresh stealth address.

---

## How BlindPool Works (4 Simple Steps)

1. **Shield BNB (`tBNB → cBNB`)**
   Wrap BNB into encrypted `cBNB` (`ConfidentialBNB`, 6 decimals: `1 unit = 0.000001 BNB`) *before* a launch begins so onchain deposit sizes never leak your bid size.
2. **Place a Blind Bid (`placeBlindBid`)**
   Submit **one encrypted transaction** (`euint64`). A per-wallet anti-whale cap is enforced **homomorphically onchain** (`FHE.min` + `FHE.sub` + `FHE.select`). Nobody—not MEV bots, not whales, not even the creator—can see individual bid sizes or total pool demand while bidding is open.
3. **Fair Clear & Real Flap Pool Launch (`closeBidding → finalizeTotalAndPrepareLaunch → executeFlapLaunch`)**
   When the window closes, **only the aggregate total demand** is marked publicly decryptable (`FHE.makePubliclyDecryptable`) and verified onchain via Zama KMS (`FHE.checkSignatures`).
   - **Target reached:** Only the exact `targetRaise` unwraps back to native BNB and triggers Flap's Direct Launch Portal (`IPortal.launchTaxTokenV2`), atomically deploying the token, seeding 50% of supply + `targetRaise` BNB into the V2 liquidity pool, and burning LP.
   - **Target missed:** The launch fails cleanly and every bidder reclaims 100% of their encrypted `cBNB` via `claimFailedRefund()`—their bid size is **never decrypted**.
4. **Private Excess Refund & Stealth Token Claim (`prepareMySettlement → claimTokens`)**
   Each bidder's pro-rata share and oversubscribed excess are computed **homomorphically in `euint128`** (`filled = (bid * targetRaise) / revealedTotal`, `refund = bid - filled`). Excess funds immediately refund in **encrypted `cBNB`**, and winners claim their public tokens to **any fresh `stealthRecipient` address**—breaking wallet-tracker / copy-trader linkage.

---

## Privacy & Threat Model

| Data Element | Visibility During Bidding | Visibility After Clearing | Who Can Decrypt / Verify |
| :--- | :--- | :--- | :--- |
| **Individual bid size** | Encrypted (`euint64`) | **Stays encrypted** (never publicly revealed on failed launches; excess stays private on oversubscribed launches) | Only the bidder (`FHE.allow`) |
| **Per-wallet anti-whale cap enforcement** | Enforced blindly in FHE (`FHE.min`) | Never reveals attempted over-cap amount | Verified by FHEVM coprocessor |
| **Total pool demand** | Encrypted (`euint64`) | Publicly verified via Zama KMS (`FHE.checkSignatures`) | Anyone can audit fair pro-rata clearing |
| **Oversubscribed refund** | N/A | Encrypted `cBNB` transfer | Only the bidder |
| **Launched token claim** | N/A | Sent to bidder-chosen **stealth wallet** | Public ERC-20 transfer unlinked to main wallet |
| **Bidder wallet address** | Public (`msg.sender`) | Public | Standard EVM tx sender (not an anonymous mixer) |

**Honest limitations:**
- BlindPool hides *amounts*, *demand*, *whale caps*, and breaks *main-wallet → token-holder* linkage via stealth claims; it does not hide the fact that a wallet submitted a transaction.
- Sybil splitting across many wallets gives **zero mathematical advantage** in a uniform pro-rata clearing auction unless a creator relies exclusively on per-wallet caps (for strict anti-Sybil caps, creators can layer proof-of-humanity/allowlists on top).

---

## Repository Structure

```text
BNB_Privacy/
├── contracts/
│   ├── contracts/
│   │   ├── ConfidentialBNB.sol            # ERC-7984-style encrypted wrapped BNB (6-dec euint64 + KMS unshield)
│   │   ├── BlindPoolLauncher.sol          # FHE sealed-bid auction + Flap Pool Launch Launcher (LauncherBase + IStrategy)
│   │   ├── BlindPoolLauncherFactory.sol   # Flap lf-v1 LauncherFactoryBase + UpgradeableBeacon (Guardian-only)
│   │   ├── interfaces/IConfidentialBNB.sol
│   │   ├── flap/                          # Canonical Flap Pool Launch (pl-v1 / lf-v1) interfaces
│   │   └── mocks/MockFlapPortal.sol       # Full local Flap Direct Launch Portal stand-in for testing
│   ├── scripts/deploy.ts                  # Local & BSC Testnet (Chain 97) deployment script
│   └── test/BlindPool.test.ts             # 5 end-to-end Zama FHEVM + Flap Pool Launch test suites
└── frontend/
    └── src/
        ├── app/page.tsx                   # BlindPool app (Interactive Demo + BSC Testnet Live mode)
        ├── components/                    # Navbar, HowItWorksStrip, LaunchRoom, CreateLaunchModal, VaultDrawer
        └── lib/                           # BSC Testnet & Flap/Zama ABIs, wallet connector, interactive simulator
```

---

## Live BSC Testnet Deployment (Chain ID 97 — Verified)

| Contract | Address (BSC Testnet) |
| :--- | :--- |
| **`ConfidentialBNB (cBNB)`** | [`0xb4b227ef70bc37a12310412b0884f1b9d635ee16`](https://testnet.bscscan.com/address/0xb4b227ef70bc37a12310412b0884f1b9d635ee16) |
| **`BlindPoolLauncherFactory` (`lf-v1`)** | [`0x7b851ccf56ede227dafe9300f71e58a7465f8343`](https://testnet.bscscan.com/address/0x7b851ccf56ede227dafe9300f71e58a7465f8343) |
| **`BlindPoolLauncher` (Beacon Impl)** | [`0x4B707B10E48E745267a5ba9C28B008D10867e9CD`](https://testnet.bscscan.com/address/0x4B707B10E48E745267a5ba9C28B008D10867e9CD) |
| **Genesis Launch (`BlindPool Genesis — $BPOOL`)** | [`0xa9415e56266E5C306c7E931812B349D1BA484Dcf`](https://testnet.bscscan.com/address/0xa9415e56266E5C306c7E931812B349D1BA484Dcf) |
| **Locked Flap `0x7777` Token Address** | `0x02aB01167a020890339426773731e01B74Ba7777` |
| **Live Zama FHE `shield()` Tx Proof** | [`0x7dd68cac...0d1c`](https://testnet.bscscan.com/tx/0x7dd68cac8829ac3b82c6874d75c29d404b4a5dbed2a70e99c947bce3270c0d1c) |
| **Live Zama FHE `placeBlindBid()` Tx Proof** | [`0xb8b019a1...dcc4`](https://testnet.bscscan.com/tx/0xb8b019a1d973163bf65e2558cde4f821fa4449a2b8114cb3b0baccd82f42dcc4) |

### Protocol Dependencies (BSC Testnet)
- **Flap Direct Launch Portal (Hub):** `0x000042108465206185A077Edc3F3fd2b49060000`
- **Flap Testnet Guardian:** `0x00004d58290854c5E9880F4b5B1993c6Ad8b0000`
- **Zama Coprocessor (BSC Testnet):** `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`
- **Zama ACL (BSC Testnet):** `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`
- **Zama KMSVerifier (BSC Testnet):** `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org`

---

## Quickstart

### 1. Smart Contracts (Compile & Run FHE + Flap Tests)
```bash
cd contracts
npm install
npm run test
```

### 2. Deploy to BSC Testnet (Chain ID 97)
```bash
cd contracts
cp .env.example .env
# Add DEPLOYER_PRIVATE_KEY funded with free tBNB from the BNB Chain Testnet faucet
npm run deploy:bscTestnet
```
Copy the printed `cBNB` and `factory` addresses into `frontend/.env.local`.

### 3. Run the Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` to explore **Interactive Demo Mode** immediately or connect MetaMask/Rabby on **BSC Testnet**.
