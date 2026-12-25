import { useRef, useState, type CSSProperties, type ReactNode } from "react";

type Messages = Record<string, string>;
type Identity = Readonly<{ chainId: number; factoryAddress: string }>;
type Wallet = Readonly<{
  account: string | null;
  chainId: number | null;
  pendingHash?: string | null;
  connect(): void;
  switchChain(): Promise<void>;
}>;
type Action = "closeBidding" | "prepareMySettlement" | "claimFailedRefund";
type Submission = {
  status: "success" | "pending" | "reverted" | "unverified";
  hash: string;
  launcherAddress?: string;
};
type AbiParameter = { name: string; type: string; components?: readonly AbiParameter[] };
type Host = Readonly<{
  wallet?: Wallet;
  quote?(): Promise<string | null>;
  encode?(parameters: readonly AbiParameter[], values: readonly unknown[]): string;
  findSalt?(): Promise<string>;
  submit?(
    input:
      | { kind: "create"; configuration: string; valueWei: string }
      | { kind: "action"; action: Action; valueWei?: string },
  ): Promise<Submission>;
  checkReceipt?(hash: string): Promise<Submission>;
  refresh?(): void;
  redirect?(path: string): boolean;
  openLauncher?(address: string): void;
}>;

type ConfigProps = {
  context: Readonly<{ identity: Identity; locale: string }>;
  messages: Messages;
  host?: Host;
};

type DetailProps = {
  context: Readonly<{
    identity: Identity;
    locale: string;
    launcherAddress: string | null;
    snapshot: Readonly<{
      state?: string | null;
      targetRaiseWei?: string | null;
      maxBidPerWalletWei?: string | null;
      saleDeadline?: string | null;
      bidderCount?: string | null;
      revealedTotalWei?: string | null;
      launched?: boolean | null;
      token?: string | null;
      pool?: string | null;
      creator?: string | null;
      cBNB?: string | null;
      hasBid?: boolean | null;
      settlementPrepared?: boolean | null;
      tokensClaimed?: boolean | null;
      failedRefundClaimed?: boolean | null;
    }> | null;
  }>;
  messages: Messages;
  host?: Host;
};

// Solid-color palette (strictly zero gradients)
const indigo = "#261c66";
const violet = "#4c22b8";
const paper = "#ffffff";
const ground = "#f7f7fa";
const ink = "#181529";
const mutedInk = "#5b5675";
const rule = "#dcd9e8";
const emerald = "#0b6b4a";
const emeraldBg = "#e8f5ef";
const stampRed = "#c8102e";
const stampBg = "#fcebed";

const shell: CSSProperties = {
  color: ink,
  background: ground,
  border: `1px solid ${rule}`,
  borderRadius: 4,
  overflow: "hidden",
  fontFamily: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  lineHeight: 1.5,
  colorScheme: "light",
  accentColor: violet,
};
const inset = "clamp(16px, 4vw, 28px)";
const heading: CSSProperties = {
  color: paper,
  padding: inset,
  background: indigo,
  borderBlockStart: `4px solid ${violet}`,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: 16,
  flexWrap: "wrap",
};
const body: CSSProperties = { padding: inset, display: "grid", gap: 20 };
const card: CSSProperties = {
  background: paper,
  border: `1px solid ${rule}`,
  borderRadius: 4,
  padding: "clamp(14px, 3vw, 20px)",
  display: "grid",
  gap: 14,
};
const fields: CSSProperties = { display: "grid", gap: 14, minWidth: 0 };
const columns: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))",
  gap: 14,
};
const inputStyle: CSSProperties = {
  appearance: "none",
  boxSizing: "border-box",
  minWidth: 0,
  width: "100%",
  minHeight: 42,
  border: `1px solid ${rule}`,
  borderRadius: 4,
  padding: "8px 11px",
  color: ink,
  background: paper,
  font: "inherit",
  fontSize: 15,
  outlineOffset: 2,
};
const monoValue: CSSProperties = {
  fontFamily: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  fontVariantNumeric: "tabular-nums",
  overflowWrap: "anywhere",
  margin: "3px 0 0",
  fontSize: 14,
  color: ink,
};
const muted: CSSProperties = { margin: 0, color: mutedInk, fontSize: 13 };
const alertBox: CSSProperties = {
  margin: 0,
  color: stampRed,
  background: stampBg,
  border: `1px solid ${stampRed}`,
  borderRadius: 4,
  padding: "8px 11px",
  fontSize: 13,
};

const factoryTarget = "0x97375cabd8b9ddcaadd9cbeec35f59e02564a706";
const addressPattern = /^0x(?!0{40}$)[a-f0-9]{40}$/i;
const hashPattern = /^0x[a-f0-9]{64}$/i;
const unsignedPattern = /^(0|[1-9][0-9]{0,77})$/;
const weiUnit = 10n ** 18n;
const microUnit = 10n ** 6n;
const minTargetUnits = 1_000n; // 0.001 tBNB
const maxTargetUnits = 100_000_000n; // 100 tBNB
const minHours = 1;
const maxHours = 720;

const factoryParameters: readonly AbiParameter[] = [
  {
    name: "config",
    type: "tuple",
    components: [
      { name: "name", type: "string" },
      { name: "symbol", type: "string" },
      { name: "meta", type: "string" },
      { name: "salt", type: "bytes32" },
      { name: "targetRaiseUnits", type: "uint64" },
      { name: "maxBidPerWalletUnits", type: "uint64" },
      { name: "saleDuration", type: "uint64" },
    ],
  },
];

function buttonStyle(disabled = false, secondary = false): CSSProperties {
  return {
    minHeight: 42,
    borderRadius: 4,
    padding: "8px 15px",
    border: secondary ? `1px solid ${rule}` : `1px solid ${violet}`,
    background: secondary ? paper : violet,
    color: secondary ? ink : paper,
    font: "inherit",
    fontSize: 14,
    fontWeight: 600,
    opacity: disabled ? 0.5 : 1,
    cursor: disabled ? "default" : "pointer",
  };
}

function supportsIdentity(identity: Identity) {
  return identity.chainId === 97 && identity.factoryAddress.toLowerCase() === factoryTarget;
}

function isHash(value: unknown): value is string {
  return typeof value === "string" && hashPattern.test(value);
}

function asBigInt(value: string | null | undefined) {
  return typeof value === "string" && unsignedPattern.test(value) ? BigInt(value) : null;
}

function formatWei(value: bigint | null, fallback: string) {
  if (value === null) return fallback;
  const whole = value / weiUnit;
  const frac = (value % weiUnit).toString().padStart(18, "0").replace(/0+$/, "");
  return `${whole}${frac ? "." + frac : ""} tBNB`;
}

function formatMicroBnb(units: bigint) {
  const whole = units / microUnit;
  const frac = (units % microUnit).toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole}${frac ? "." + frac : ""} tBNB`;
}

function parseMicroBnb(text: string) {
  const match = /^(0|[1-9][0-9]{0,5})(?:\.([0-9]{1,6}))?$/.exec(text.trim());
  if (!match) return null;
  return BigInt(match[1]) * microUnit + BigInt((match[2] ?? "").padEnd(6, "0"));
}

function readableTime(value: string | null | undefined, fallback: string, locale: string) {
  const seconds = asBigInt(value);
  return seconds !== null && seconds > 0n && seconds <= 253402300799n
    ? Intl.DateTimeFormat(locale, {
        timeZone: "UTC",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(Number(seconds) * 1000) + " UTC"
    : fallback;
}

function shortAddress(addr: string) {
  return addr.length > 14 ? `${addr.slice(0, 8)}…${addr.slice(-6)}` : addr;
}

function localizedError(cause: unknown, m: Messages, fallback: string) {
  if (!(cause instanceof Error)) return fallback;
  const map: Record<string, string> = {
    walletUnavailable: m.walletUnavailable,
    connectWallet: m.connectWallet,
    wrongChain: m.switchChain,
    walletRejected: m.walletRejected,
    walletBusy: m.walletBusy,
    simulationFailed: m.simulationFailed,
    creationFeeChanged: m.feeChanged,
    factoryUnavailable: m.factoryUnavailable,
    invalidTransaction: m.submitError,
    saltUnavailable: m.saltUnavailable,
    receiptUnavailable: m.receiptError,
  };
  return Object.hasOwn(map, cause.message) ? map[cause.message] : fallback;
}

function recoveryNeeded(receipt: Submission | null) {
  return receipt?.status === "pending" || receipt?.status === "unverified";
}

function visibleReceipt(receipt: Submission | null, pendingHash: string | null | undefined) {
  if (isHash(pendingHash) && receipt?.hash !== pendingHash) {
    return { status: "pending", hash: pendingHash } as const;
  }
  return receipt;
}

function StatusReceipt({ receipt, m }: { receipt: Submission | null; m: Messages }) {
  if (!receipt) return null;
  const labelMap = {
    success: m.success,
    pending: m.pending,
    reverted: m.reverted,
    unverified: m.unverified,
  };
  const ok = receipt.status === "success";
  return (
    <div
      role="status"
      style={{
        background: ok ? emeraldBg : paper,
        border: `1px solid ${ok ? emerald : rule}`,
        borderRadius: 4,
        padding: "10px 12px",
        display: "grid",
        gap: 4,
      }}
    >
      <span style={{ fontSize: 13, fontWeight: 600, color: ok ? emerald : ink }}>
        {labelMap[receipt.status]}
      </span>
      {isHash(receipt.hash) && <span style={monoValue}>{receipt.hash}</span>}
    </div>
  );
}

function Header({ title, intro, network, badge }: { title: string; intro: string; network: string; badge: string }) {
  return (
    <header style={heading}>
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <p style={{ margin: "0 0 6px", fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "#c9c3f0" }}>
          {badge}
        </p>
        <h2 style={{ margin: 0, fontSize: "clamp(22px, 4vw, 30px)", lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.02em" }}>
          {title}
        </h2>
        <p style={{ margin: "8px 0 0", fontSize: 14, color: "#dcd9f2" }}>{intro}</p>
      </div>
      <span style={{ padding: "4px 10px", border: "1px solid #6c61b8", borderRadius: 4, background: "#1b134d", color: paper, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>
        {network}
      </span>
    </header>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label style={{ display: "grid", gap: 5, minWidth: 0, alignContent: "start" }}>
      <span style={{ fontWeight: 600, fontSize: 13, color: ink }}>{label}</span>
      {children}
      {hint && <span style={muted}>{hint}</span>}
    </label>
  );
}

function Datum({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <dt style={muted}>{label}</dt>
      <dd style={monoValue}>{children}</dd>
    </div>
  );
}

const initialForm = {
  name: "",
  symbol: "",
  targetRaise: "0.02",
  maxPerWallet: "0.015",
  durationHours: "24",
};
type FormState = typeof initialForm;

function validateDraft(form: FormState) {
  const name = form.name.trim();
  const symbol = form.symbol.trim().toUpperCase();
  const targetUnits = parseMicroBnb(form.targetRaise);
  const capUnits = parseMicroBnb(form.maxPerWallet);
  const hoursMatch = /^([1-9][0-9]{0,2})$/.exec(form.durationHours.trim());
  const hours = hoursMatch ? Number(hoursMatch[1]) : null;
  if (
    !name ||
    name.length > 64 ||
    !symbol ||
    symbol.length > 16 ||
    targetUnits === null ||
    targetUnits < minTargetUnits ||
    targetUnits > maxTargetUnits ||
    capUnits === null ||
    capUnits < minTargetUnits ||
    capUnits > targetUnits ||
    hours === null ||
    hours < minHours ||
    hours > maxHours
  ) {
    return null;
  }
  return {
    name,
    symbol,
    targetUnits,
    capUnits,
    hours,
    saleDuration: BigInt(hours) * 3600n,
  };
}

type DraftValues = NonNullable<ReturnType<typeof validateDraft>>;

export function LauncherConfig({ context, messages: m, host }: ConfigProps) {
  const [form, setForm] = useState<FormState>(initialForm);
  const [review, setReview] = useState<{ values: DraftValues; fee: string | null } | null>(null);
  const [prepared, setPrepared] = useState<{ configuration: string; account: string; valueWei: string } | null>(null);
  const [result, setResult] = useState<{ account: string; receipt: Submission } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const draft = validateDraft(form);
  const account = host?.wallet?.account ?? null;
  const wrongChain = host?.wallet?.chainId !== context.identity.chainId;
  const canTransact =
    supportsIdentity(context.identity) &&
    !!host?.wallet &&
    !!host?.quote &&
    !!host?.findSalt &&
    !!host?.encode &&
    !!host?.submit;
  const receipt = visibleReceipt(
    result?.account === account?.toLowerCase() ? result?.receipt ?? null : null,
    host?.wallet?.pendingHash,
  );
  const waiting = recoveryNeeded(receipt);
  const created =
    receipt?.status === "success" &&
    typeof receipt.launcherAddress === "string" &&
    addressPattern.test(receipt.launcherAddress)
      ? receipt.launcherAddress
      : null;
  const finished = receipt?.status === "success";
  const sameWallet = !!account && prepared?.account === account.toLowerCase();

  function updateField(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setReview(null);
    setPrepared(null);
    setError(null);
  }

  async function openReview() {
    const values = validateDraft(form);
    if (!values || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const fee = canTransact ? await host?.quote?.() : null;
      if (canTransact && (fee == null || !unsignedPattern.test(fee))) {
        setError(m.feeUnavailable);
      }
      setReview({ values, fee: fee != null && unsignedPattern.test(fee) ? fee : null });
    } catch {
      setError(m.feeUnavailable);
      setReview({ values, fee: null });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function prepareLaunch() {
    if (!canTransact || !review || !draft || lock.current || finished || waiting) return;
    if (!account) {
      host?.wallet?.connect();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    setPrepared(null);
    try {
      if (wrongChain) {
        await host?.wallet?.switchChain();
        return;
      }
      const fee = await host?.quote?.();
      if (fee == null || !unsignedPattern.test(fee)) {
        setError(m.feeUnavailable);
        return;
      }
      if (review.fee !== null && fee !== review.fee) {
        setReview({ ...review, fee });
        setError(m.feeChanged);
        return;
      }
      const salt = await host?.findSalt?.();
      if (!isHash(salt)) {
        setError(m.saltUnavailable);
        return;
      }
      const { values } = review;
      const configuration = host?.encode?.(factoryParameters, [
        {
          name: values.name,
          symbol: values.symbol,
          meta: "",
          salt,
          targetRaiseUnits: values.targetUnits,
          maxBidPerWalletUnits: values.capUnits,
          saleDuration: values.saleDuration,
        },
      ]);
      if (!configuration) {
        setError(m.prepareError);
        return;
      }
      setPrepared({ configuration, account: account.toLowerCase(), valueWei: fee });
    } catch (cause) {
      setError(localizedError(cause, m, m.prepareError));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirmLaunch() {
    if (!canTransact || !prepared || !account || !sameWallet || wrongChain || lock.current || finished || waiting) {
      return;
    }
    if (!validateDraft(form)) {
      setPrepared(null);
      setError(m.draftIncomplete);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const outcome = await host?.submit?.({
        kind: "create",
        configuration: prepared.configuration,
        valueWei: prepared.valueWei,
      });
      if (outcome) setResult({ account: account.toLowerCase(), receipt: outcome });
      setPrepared(null);
    } catch (cause) {
      setPrepared(null);
      setError(localizedError(cause, m, m.submitError));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function recheckCreation() {
    if (!account || !receipt || !isHash(receipt.hash) || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const outcome = await host?.checkReceipt?.(receipt.hash);
      if (outcome) setResult({ account: account.toLowerCase(), receipt: outcome });
    } catch (cause) {
      setError(localizedError(cause, m, m.receiptError));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const parsedTarget = parseMicroBnb(form.targetRaise);
  const parsedCap = parseMicroBnb(form.maxPerWallet);
  const targetInvalid =
    form.targetRaise !== "" &&
    (parsedTarget === null || parsedTarget < minTargetUnits || parsedTarget > maxTargetUnits);
  const capInvalid =
    form.maxPerWallet !== "" &&
    (parsedCap === null ||
      parsedCap < minTargetUnits ||
      (parsedTarget !== null && parsedCap > parsedTarget));

  return (
    <section style={shell} aria-label={m.createTitle}>
      <Header title={m.createTitle} intro={m.createIntro} network={m.network} badge={m.badge} />
      <div
        style={{
          ...body,
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
          alignItems: "start",
        }}
      >
        <fieldset disabled={busy || waiting || finished} style={{ ...card, border: `1px solid ${rule}`, margin: 0 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: indigo }}>{m.tokenSection}</h3>
          <div style={columns}>
            <Field label={m.name}>
              <input
                name="name"
                value={form.name}
                placeholder={m.namePlaceholder}
                maxLength={64}
                autoComplete="off"
                required
                style={inputStyle}
                onChange={(event) => updateField("name", event.target.value)}
              />
            </Field>
            <Field label={m.symbol}>
              <input
                name="symbol"
                value={form.symbol}
                placeholder={m.symbolPlaceholder}
                maxLength={16}
                autoComplete="off"
                required
                style={inputStyle}
                onChange={(event) => updateField("symbol", event.target.value)}
              />
            </Field>
          </div>

          <h3 style={{ margin: "6px 0 0", paddingBlockStart: 12, borderBlockStart: `1px solid ${rule}`, fontSize: 15, fontWeight: 700, color: indigo }}>
            {m.termsSection}
          </h3>
          <div style={fields}>
            <Field label={m.targetRaise} hint={m.targetHint}>
              <input
                name="targetRaise"
                value={form.targetRaise}
                type="text"
                inputMode="decimal"
                maxLength={16}
                required
                aria-invalid={targetInvalid}
                style={inputStyle}
                onChange={(event) => updateField("targetRaise", event.target.value)}
              />
            </Field>
            <Field label={m.maxPerWallet} hint={m.maxPerWalletHint}>
              <input
                name="maxPerWallet"
                value={form.maxPerWallet}
                type="text"
                inputMode="decimal"
                maxLength={16}
                required
                aria-invalid={capInvalid}
                style={inputStyle}
                onChange={(event) => updateField("maxPerWallet", event.target.value)}
              />
            </Field>
            <Field label={m.durationHours} hint={m.durationHint}>
              <input
                name="durationHours"
                value={form.durationHours}
                type="text"
                inputMode="numeric"
                maxLength={3}
                required
                style={inputStyle}
                onChange={(event) => updateField("durationHours", event.target.value)}
              />
            </Field>
          </div>
        </fieldset>

        <aside style={card}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: indigo }}>
            {review ? m.reviewCreation : m.summary}
          </h3>
          <dl style={{ margin: 0, display: "grid", gap: 12 }}>
            <Datum label={m.token}>
              {review
                ? `${review.values.name} (${review.values.symbol})`
                : `${form.name.trim() || m.unknown}${form.symbol.trim() ? ` (${form.symbol.trim().toUpperCase()})` : ""}`}
            </Datum>
            <Datum label={m.target}>
              {review
                ? formatMicroBnb(review.values.targetUnits)
                : parsedTarget !== null && !targetInvalid
                  ? formatMicroBnb(parsedTarget)
                  : m.unknown}
            </Datum>
            <Datum label={m.walletCap}>
              {review
                ? formatMicroBnb(review.values.capUnits)
                : parsedCap !== null && !capInvalid
                  ? formatMicroBnb(parsedCap)
                  : m.unknown}
            </Datum>
            <Datum label={m.biddingWindow}>
              {review ? `${review.values.hours} ${m.hoursUnit}` : `${form.durationHours || m.unknown} ${m.hoursUnit}`}
            </Datum>
            <Datum label={m.poolSplit}>{m.poolSplitValue}</Datum>
            <Datum label={m.privacyModel}>{m.privacyModelValue}</Datum>
            <Datum label={m.factory}>
              <span title={context.identity.factoryAddress}>{shortAddress(context.identity.factoryAddress)}</span>
            </Datum>
            {review && canTransact && (
              <Datum label={m.creationFee}>{formatWei(asBigInt(review.fee), m.unknown)}</Datum>
            )}
            {sameWallet && account && <Datum label={m.walletAccount}>{shortAddress(account)}</Datum>}
          </dl>

          <p
            role="status"
            style={{
              margin: 0,
              paddingBlockStart: 12,
              borderBlockStart: `1px solid ${rule}`,
              fontSize: 13,
              fontWeight: 600,
              color: draft ? emerald : mutedInk,
            }}
          >
            {review
              ? canTransact
                ? sameWallet
                  ? m.confirmReady
                  : m.prepareHelp
                : m.reviewOnly
              : draft
                ? m.draftReady
                : m.draftIncomplete}
          </p>

          {error && <p role="alert" style={alertBox}>{error}</p>}
          <StatusReceipt receipt={receipt} m={m} />

          {created && (
            <div style={{ display: "grid", gap: 10 }}>
              <dl style={{ margin: 0 }}>
                <Datum label={m.launcher}>{created}</Datum>
              </dl>
              {host?.openLauncher && (
                <button
                  type="button"
                  style={buttonStyle()}
                  onClick={() => host?.openLauncher?.(created)}
                >
                  {m.openLauncher}
                </button>
              )}
            </div>
          )}

          {waiting && host?.checkReceipt && (
            <button type="button" disabled={busy} style={buttonStyle(busy)} onClick={() => void recheckCreation()}>
              {m.checkReceipt}
            </button>
          )}

          {!waiting && !finished && (
            <div style={{ display: "grid", gap: 8 }}>
              {review && canTransact && (
                <button
                  type="button"
                  disabled={busy || !draft}
                  style={buttonStyle(busy || !draft)}
                  onClick={sameWallet && !wrongChain ? () => void confirmLaunch() : () => void prepareLaunch()}
                >
                  {busy
                    ? m.working
                    : !account
                      ? m.connectWallet
                      : wrongChain
                        ? m.switchChain
                        : sameWallet
                          ? m.confirmCreation
                          : m.prepareCreation}
                </button>
              )}
              <button
                type="button"
                disabled={busy || (!draft && !review)}
                style={buttonStyle(busy || (!draft && !review), !!review)}
                onClick={
                  review
                    ? () => {
                        setReview(null);
                        setPrepared(null);
                        setError(null);
                      }
                    : () => void openReview()
                }
              >
                {review ? m.editConfiguration : busy ? m.working : m.reviewCreation}
              </button>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

export function Launcher({ context, messages: m, host }: DetailProps) {
  const [navigationFailed, setNavigationFailed] = useState(false);
  const [reviewAction, setReviewAction] = useState<{ action: Action; account: string } | null>(null);
  const [result, setResult] = useState<{ account: string; action?: Action; receipt: Submission } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const { launcherAddress, snapshot, identity } = context;
  const stateNum = snapshot?.state != null && unsignedPattern.test(snapshot.state) ? Number(snapshot.state) : null;
  const targetWei = asBigInt(snapshot?.targetRaiseWei);
  const capWei = asBigInt(snapshot?.maxBidPerWalletWei);
  const deadlineSec = asBigInt(snapshot?.saleDeadline);
  const bidders = asBigInt(snapshot?.bidderCount);
  const revealedWei = asBigInt(snapshot?.revealedTotalWei);
  const tokenIssued = snapshot?.launched === true || stateNum === 3;
  const issuedToken = snapshot?.token && addressPattern.test(snapshot.token) ? snapshot.token : null;
  const issuedPool = snapshot?.pool && addressPattern.test(snapshot.pool) ? snapshot.pool : null;

  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const deadlinePassed = deadlineSec !== null && nowSec >= deadlineSec;

  const phaseLabels: Record<number, string> = {
    0: m.phaseBidding,
    1: m.phaseRevealing,
    2: m.phaseUnshielding,
    3: m.phaseLaunched,
    4: m.phaseFailed,
  };
  const statusLabel = stateNum !== null && Object.hasOwn(phaseLabels, stateNum) ? phaseLabels[stateNum] : m.unknown;
  const statusColor =
    stateNum === 3 ? emerald : stateNum === 4 ? stampRed : stateNum === 0 ? violet : indigo;
  const statusBg =
    stateNum === 3 ? emeraldBg : stateNum === 4 ? stampBg : "#efecfa";

  const canTransact = supportsIdentity(identity) && !!host?.wallet && !!host?.submit;
  const account = host?.wallet?.account?.toLowerCase() ?? null;
  const wrongChain = host?.wallet?.chainId !== identity.chainId;
  const currentResult = result?.account === account ? result : null;
  const receipt = visibleReceipt(currentResult?.receipt ?? null, host?.wallet?.pendingHash);
  const waiting = recoveryNeeded(receipt);

  const options: Record<Action, { enabled: boolean; label: string; help: string }> = {
    closeBidding: {
      enabled: stateNum === 0 && deadlinePassed,
      label: m.closeBidding,
      help: m.closeBiddingHelp,
    },
    prepareMySettlement: {
      enabled: stateNum === 3 && snapshot?.hasBid === true && snapshot?.settlementPrepared === false,
      label: m.prepareSettlement,
      help: m.prepareSettlementHelp,
    },
    claimFailedRefund: {
      enabled: stateNum === 4 && snapshot?.hasBid === true && snapshot?.failedRefundClaimed === false,
      label: m.claimFailedRefund,
      help: m.claimFailedRefundHelp,
    },
  };

  function actionReady(action: Action) {
    return (
      options[action].enabled &&
      !(receipt?.status === "success" && currentResult?.action === action)
    );
  }

  async function switchWalletChain() {
    if (!wrongChain || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await host?.wallet?.switchChain();
    } catch (cause) {
      setError(localizedError(cause, m, m.walletUnavailable));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function startAction(action: Action) {
    if (!canTransact || !account || wrongChain || !actionReady(action) || waiting || lock.current) return;
    setError(null);
    setReviewAction({ action, account });
  }

  function applyOutcome(outcome: Submission, ctx: { account: string; action?: Action }) {
    setResult({ ...ctx, receipt: outcome });
    if (outcome.status === "success") {
      host?.refresh?.();
    }
  }

  async function confirmAction() {
    if (
      !reviewAction ||
      !canTransact ||
      !actionReady(reviewAction.action) ||
      waiting ||
      lock.current ||
      wrongChain ||
      account !== reviewAction.account
    ) {
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const outcome = await host?.submit?.({ kind: "action", action: reviewAction.action });
      if (outcome) applyOutcome(outcome, { account: reviewAction.account, action: reviewAction.action });
    } catch (cause) {
      setError(localizedError(cause, m, m.submitError));
    } finally {
      setReviewAction(null);
      lock.current = false;
      setBusy(false);
    }
  }

  async function recheckAction() {
    if (!account || !receipt || !isHash(receipt.hash) || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const outcome = await host?.checkReceipt?.(receipt.hash);
      if (outcome) applyOutcome(outcome, { account, action: currentResult?.action });
    } catch (cause) {
      setError(localizedError(cause, m, m.receiptError));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const reviewStale =
    !!reviewAction && (!actionReady(reviewAction.action) || reviewAction.account !== account || wrongChain);
  const availableActions = (["closeBidding", "prepareMySettlement", "claimFailedRefund"] as const).filter(
    (action) => actionReady(action),
  );

  return (
    <section style={shell} aria-label={m.detailTitle}>
      <Header title={m.detailTitle} intro={m.detailIntro} network={m.network} badge={m.badge} />
      <div style={body}>
        {launcherAddress ? (
          <>
            <div style={card}>
              <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                <div>
                  <p style={muted}>{m.statusLabel}</p>
                  <p style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 700, color: indigo }}>{statusLabel}</p>
                </div>
                <span
                  style={{
                    borderRadius: 4,
                    padding: "4px 10px",
                    background: statusBg,
                    border: `1px solid ${statusColor}`,
                    color: statusColor,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {statusLabel}
                </span>
              </div>

              <dl style={{ ...columns, margin: 0, paddingBlockStart: 12, borderBlockStart: `1px solid ${rule}` }}>
                <Datum label={m.targetMetric}>{formatWei(targetWei, m.unknown)}</Datum>
                <Datum label={m.capMetric}>{formatWei(capWei, m.unknown)}</Datum>
                <Datum label={m.biddersMetric}>{bidders !== null ? bidders.toString() : m.unknown}</Datum>
                <Datum label={m.deadlineMetric}>{readableTime(snapshot?.saleDeadline, m.unknown, context.locale)}</Datum>
                <Datum label={m.revealedMetric}>
                  {stateNum === 0 || stateNum === 1 ? m.hiddenDemand : formatWei(revealedWei, m.unknown)}
                </Datum>
                {issuedToken && <Datum label={m.issuedToken}>{issuedToken}</Datum>}
                {issuedPool && <Datum label={m.issuedPool}>{issuedPool}</Datum>}
              </dl>

              {!snapshot && <p role="status" style={muted}>{m.noData}</p>}
            </div>

            <div style={{ background: emeraldBg, border: `1px solid ${emerald}`, borderRadius: 4, padding: "12px 15px", display: "grid", gap: 6 }}>
              <strong style={{ fontSize: 13, color: emerald }}>{m.fheNoteTitle}</strong>
              <p style={{ margin: 0, fontSize: 13, color: ink }}>{m.fheNoteBody}</p>
            </div>

            {canTransact && (
              <section style={card} aria-label={m.actionsTitle}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: indigo }}>{m.actionsTitle}</h3>

                {account && (
                  <dl style={{ ...columns, margin: 0 }}>
                    <Datum label={m.walletAccount}>{shortAddress(account)}</Datum>
                    <Datum label={m.bidRecorded}>
                      {snapshot?.hasBid === true ? m.yes : snapshot?.hasBid === false ? m.no : m.unknown}
                    </Datum>
                    <Datum label={m.settlementStatus}>
                      {snapshot?.settlementPrepared === true
                        ? m.yes
                        : snapshot?.settlementPrepared === false
                          ? m.no
                          : m.unknown}
                    </Datum>
                    <Datum label={m.claimedStatus}>
                      {snapshot?.tokensClaimed === true
                        ? m.yes
                        : snapshot?.tokensClaimed === false
                          ? m.no
                          : m.unknown}
                    </Datum>
                    {stateNum === 4 && (
                      <Datum label={m.refundedStatus}>
                        {snapshot?.failedRefundClaimed === true
                          ? m.yes
                          : snapshot?.failedRefundClaimed === false
                            ? m.no
                            : m.unknown}
                      </Datum>
                    )}
                  </dl>
                )}

                {reviewAction && (
                  <div style={{ border: `1px solid ${rule}`, background: ground, borderRadius: 4, padding: 14, display: "grid", gap: 10 }}>
                    <h4 style={{ margin: 0, fontSize: 15, color: indigo }}>{options[reviewAction.action].label}</h4>
                    <p style={muted}>{reviewStale ? m.reviewChanged : options[reviewAction.action].help}</p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        disabled={busy || reviewStale}
                        style={buttonStyle(busy || reviewStale)}
                        onClick={() => void confirmAction()}
                      >
                        {busy ? m.working : m.confirmTransaction}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        style={buttonStyle(busy, true)}
                        onClick={() => setReviewAction(null)}
                      >
                        {m.back}
                      </button>
                    </div>
                  </div>
                )}

                {!reviewAction && !waiting && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {!account ? (
                      <button type="button" style={buttonStyle()} onClick={() => host?.wallet?.connect()}>
                        {m.connectWallet}
                      </button>
                    ) : wrongChain ? (
                      <button
                        type="button"
                        disabled={busy}
                        style={buttonStyle(busy)}
                        onClick={() => void switchWalletChain()}
                      >
                        {m.switchChain}
                      </button>
                    ) : (
                      availableActions.map((action) => (
                        <button
                          key={action}
                          type="button"
                          disabled={busy}
                          style={buttonStyle(busy)}
                          onClick={() => startAction(action)}
                        >
                          {busy ? m.working : options[action].label}
                        </button>
                      ))
                    )}
                  </div>
                )}

                {error && <p role="alert" style={alertBox}>{error}</p>}
                <StatusReceipt receipt={receipt} m={m} />

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {waiting && host?.checkReceipt && (
                    <button
                      type="button"
                      disabled={busy}
                      style={buttonStyle(busy)}
                      onClick={() => void recheckAction()}
                    >
                      {m.checkReceipt}
                    </button>
                  )}
                  {host?.refresh && (
                    <button
                      type="button"
                      disabled={busy}
                      style={buttonStyle(busy, true)}
                      onClick={() => host?.refresh?.()}
                    >
                      {m.refresh}
                    </button>
                  )}
                </div>
              </section>
            )}

            {tokenIssued && issuedToken && host?.redirect && (
              <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
                <button
                  type="button"
                  style={buttonStyle()}
                  onClick={() =>
                    setNavigationFailed(host?.redirect?.(`/bnb-testnet/${issuedToken.toLowerCase()}`) !== true)
                  }
                >
                  {m.openToken}
                </button>
                {navigationFailed && <p role="status" style={muted}>{m.openTokenFailed}</p>}
              </div>
            )}
          </>
        ) : (
          <div style={card}>
            <p role="status" style={muted}>{m.noInstance}</p>
          </div>
        )}

        <details style={card}>
          <summary style={{ fontWeight: 700, fontSize: 14, color: indigo, cursor: "pointer" }}>{m.contracts}</summary>
          <dl style={{ margin: "12px 0 0", display: "grid", gap: 12 }}>
            <Datum label={m.factory}>{identity.factoryAddress}</Datum>
            {launcherAddress && <Datum label={m.launcher}>{launcherAddress}</Datum>}
            {snapshot?.creator && addressPattern.test(snapshot.creator) && (
              <Datum label={m.creator}>{snapshot.creator}</Datum>
            )}
            {snapshot?.cBNB && addressPattern.test(snapshot.cBNB) && (
              <Datum label={m.cbnbContract}>{snapshot.cBNB}</Datum>
            )}
          </dl>
        </details>
      </div>
    </section>
  );
}
