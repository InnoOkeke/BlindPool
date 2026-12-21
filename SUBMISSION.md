# BlindPool — HackQuest Submission Kit

**Tracks Targeted:**
- **Zama — Confidential Onchain Finance** ($10,000 cUSDT, BSC Testnet)
- **Flap — Privacy-Powered Token Launches** ($5,000, Flap Pool Launch `lf-v1`)

---

## 1. Mandatory 4 Links Checklist (HackQuest)
- [ ] **Project Codebase (GitHub):** Push this repo publicly (verify `contracts/.env` is NOT committed — `.gitignore` already excludes it!)
- [ ] **Live App Website URL:** Deploy `frontend/` to Vercel (Root Directory: `frontend`)
- [ ] **X (Twitter) Post:** Copy & customize the thread below
- [ ] **3-Minute Video Pitch:** Record screen walkthrough using the script below (Loom / OBS)

---

## 2. Live BSC Testnet Contract Proof (Chain ID 97)
- **ConfidentialBNB (`cBNB`):** `0xb4b227ef70bc37a12310412b0884f1b9d635ee16`
  - BscScan: https://testnet.bscscan.com/address/0xb4b227ef70bc37a12310412b0884f1b9d635ee16
- **BlindPoolLauncherFactory (`lf-v1`):** `0x7b851ccf56ede227dafe9300f71e58a7465f8343`
  - BscScan: https://testnet.bscscan.com/address/0x7b851ccf56ede227dafe9300f71e58a7465f8343
- **BlindPoolLauncher (Beacon Impl):** `0x4B707B10E48E745267a5ba9C28B008D10867e9CD`
  - BscScan: https://testnet.bscscan.com/address/0x4B707B10E48E745267a5ba9C28B008D10867e9CD
- **Official Flap Direct Launch Portal (Hub):** `0x000042108465206185A077Edc3F3fd2b49060000`
- **Live Zama FHE `shield(0.001 tBNB)` Tx:** https://testnet.bscscan.com/tx/0x7dd68cac8829ac3b82c6874d75c29d404b4a5dbed2a70e99c947bce3270c0d1c
- **Genesis BlindPool (`$BPOOL`) Launcher:** https://testnet.bscscan.com/address/0xa9415e56266E5C306c7E931812B349D1BA484Dcf
- **Locked Flap `0x7777` Vanity Token:** `0x02aB01167a020890339426773731e01B74Ba7777`
- **Genesis Create Launch Tx:** https://testnet.bscscan.com/tx/0x438e0b07f3c96ca51aaac0968699a7cec05dcf2d58bdcefa509622e2d23656c4
- **Live Zama FHE `placeBlindBid()` Tx:** https://testnet.bscscan.com/tx/0xb8b019a1d973163bf65e2558cde4f821fa4449a2b8114cb3b0baccd82f42dcc4
- **Live Encrypted Total Pool `euint64` Handle:** `0x3c25a136fe015cb26ad9ba4e33c86d1d0998f158c7ff00000000000000610500`

---

## 3. Ready-to-Post X (Twitter) Launch Thread

**Tweet 1 (Hook):**
> Block-0 snipers and wallet-tracking copy-traders ruin token launches on BNB Chain.
>
> Introducing **BlindPool** — a sniper-proof confidential token launchpad powered by @zama FHE and @flapdotsh Pool Launch, live on BNB Smart Chain Testnet.
>
> Here's how it works in 4 simple steps 🧵👇

**Tweet 2 (The 4 Steps):**
> 1/ Shield BNB into encrypted `cBNB` before any launch starts so deposit sizes never leak your bid.
> 2/ Place 1 encrypted bid (`euint64`). Anti-whale caps are enforced homomorphically onchain — bots & whales see zero amounts and zero total demand.
> 3/ When time ends, Zama KMS verifies ONLY the aggregate total and launches a real Flap V2 DEX pool with burned LP.
> 4/ Excess BNB refunds privately in `cBNB`, and winners claim tokens to ANY fresh stealth wallet — killing copy-trading.

**Tweet 3 (Tech + Links):**
> Why Zama FHE is essential here (not cosmetic):
> - No 2-step commit-reveal griefing
> - Homomorphic anti-whale cap (`FHE.min`) + pro-rata math (`FHE.mul`/`FHE.div`) in `euint128`
> - Real `lf-v1` Flap Pool Launch LauncherFactory + Guardian-only beacon proxy
>
> Try it live & inspect the BSC Testnet contracts 👇
> 🌐 App: https://blindpool-eight.vercel.app
> 💻 GitHub: https://github.com/InnoOkeke/BlindPool
> Built for the @BNBChainDevs Privacy Hackathon!

---

## 4. 3-Minute Video Pitch & Screen Demo Script

- **0:00–0:25 | The Problem:**
  Open BlindPool (`http://localhost:3000` or Vercel URL). Explain: *"On transparent token launches today, sniper bots scoop blocks 0–2, whales get front-run, and active traders get copy-traded on wallet trackers. Standard commit-reveal auctions break because users have to send two transactions and refuse to reveal when demand looks weak."*
- **0:25–0:55 | What BlindPool Does (4-Step Strip):**
  Point to the 4-step strip: *"BlindPool solves this using Zama FHE + Flap Pool Launch on BNB Smart Chain Testnet. Step 1: Shield BNB into encrypted cBNB. Step 2: Submit one blind bid — per-wallet anti-whale caps run homomorphically onchain. Step 3: When time closes, Zama KMS verifies only the aggregate total and triggers Flap's Pool Launch Portal to seed a real V2 pool with burned LP. Step 4: Oversubscribed funds refund privately in cBNB, and winners claim tokens to any fresh stealth address."*
- **0:55–1:55 | Live App Walkthrough (BlindCat Launch Room):**
  1. Open the **Shielded cBNB Vault** → show encrypted balance + toggle `userDecrypt`.
  2. Enter **BlindCat ($BCAT)** → submit an encrypted bid (try bidding above the wallet cap to show FHE anti-whale clamping!).
  3. Point directly to the **Live Privacy Inspector** on the right: show what BscScan/snipers see (`0x...euint64` ciphertext handles, `Total Committed: Hidden`) vs. what only you decrypt.
  4. Click **Fast-Forward Close & Launch Flap Pool** → show uniform fair pro-rata clearing & Flap V2 LP burned.
  5. Paste a fresh **Stealth Recipient Wallet** and click **Claim** → show tokens sent to the stealth wallet (0 tokens in main wallet) + private `cBNB` refund credited back to your vault.
- **1:55–2:35 | Real BSC Testnet Contracts & Tests:**
  Flip to **BSC Testnet (Live)** mode in the navbar, click the live `cBNB` & `BlindPoolFactory` BscScan links (`0xb4b2...ee16`, `0x7b85...8343`) and live Zama FHE `shield()` tx (`0x7dd68cac...0d1c`), and briefly show `npm run test` (`5/5 passing` FHEVM + Flap Pool Launch tests).
- **2:35–3:00 | Privacy Model & Long-Term Vision:**
  Summarize clearly what stays private (every bid size, whale caps, excess refunds, failed-launch bids forever), who can verify (Zama KMS signatures on aggregate clearing total), and how BlindPool scales as BNB Chain's sniper-proof fair launchpad on mainnet.

---

## 5. Publish to GitHub & Vercel (2 Minutes)

```bash
# 1. Confirm secrets are NOT tracked
git status

# 2. Initialize & push to GitHub
git init
git add .
git commit -m "feat: BlindPool anti-sniper FHE launchpad on BNB Chain + Flap Pool Launch"
git branch -M main
git remote add origin https://github.com/<YOUR_USER>/blindpool.git
git push -u origin main
```

Then on **Vercel**:
1. Import your GitHub repo
2. Set **Root Directory** to `frontend`
3. Deploy (default BSC Testnet addresses are already baked into `frontend/src/lib/contracts.ts`, or optionally set `NEXT_PUBLIC_CBNB_ADDRESS` and `NEXT_PUBLIC_FACTORY_ADDRESS` in Vercel env vars).
