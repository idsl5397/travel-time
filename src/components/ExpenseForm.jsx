import { useEffect, useState } from "react";
import { RefreshCw, Trash2, Undo2 } from "lucide-react";
import Sheet from "./Sheet.jsx";
import DraftNote from "./DraftNote.jsx";
import SlideBar from "./SlideBar.jsx";
import { ExpenseIcon } from "./Icons.jsx";
import { formatDay } from "../lib/date.js";
import { useDraft } from "../lib/drafts.js";
import { COLLECT, CURRENCIES, EXPENSE_CATEGORIES, FUND, HOME, LEND, REFUND, REPAY, fillShares, formatMoney, isRefund, isTransfer, parseAmount, partsOf, toHome } from "../lib/money.js";
import { referenceRates } from "../lib/rates.js";
import { removeExpense, saveExpense } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

/** people：可以選的人 [{ id, name }]；payers：可以付錢的，多了公費；expense 有 id 是編輯，沒有是新增；expense.local 是當地幣別，用來排選單；expense.repay 是建議的還款對象 { from, to }；onRefund：替正在編輯的花費記退款 */
const KINDS = ["花費", REFUND, LEND, REPAY].map((id) => ({ id, label: id }));
const SPLITS = [{ id: "even", label: "平分" }, { id: "own", label: "各自金額" }];
const WHO = { [LEND]: ["誰借出", "借給誰"], [REPAY]: ["誰還錢", "還給誰"] };

export default function ExpenseForm({ trip, expense: { local, repay, ...expense }, people, payers = people, onClose, onRefund }) {
    const other = (id) => people.find((p) => p.id !== id)?.id;
    const freshForm = { category: "餐飲", ...expense, title: expense.title === expense.category ? "" : expense.title ?? "", amount: String((expense.category === COLLECT && expense.id ? expense.amount / expense.split.length : expense.amount) ?? ""),
    };
    const fresh = {
        form: freshForm,
        own: expense.shares ? Object.fromEntries(Object.entries(expense.shares).map(([id, n]) => [id, String(n)])) : null, // 各自的金額（輸入的文字）；null 代表平分
        to: isTransfer(expense) ? expense.split[0] : other(expense.payer),
        rateText: null, // null：沒動過，用旅程的匯率，沒有就用參考匯率
    };
    // 退款會先帶入原本那筆，同一筆才帶回草稿；一般新增不管預設值有沒有變
    const refunding = !expense.id && expense.category === REFUND;
    const { value, setValue, restored, finish, reset } = useDraft(
        expense.id ? `expense:${expense.id}` : `expense:${expense.category ?? "new"}:${trip.id}`,
        fresh,
        expense.id ? expense : refunding ? { ...expense, date: null } : null,
        (draft) => {
            // 草稿裡的旅伴可能已經離開
            const has = (list, id) => list.some((p) => p.id === id);
            const split = draft.form.split.filter((id) => has(people, id));
            return {
                ...draft, to: has(people, draft.to) ? draft.to : fresh.to,
                form: { ...draft.form, payer: has(payers, draft.form.payer) ? draft.form.payer : freshForm.payer, split: split.length ? split : freshForm.split },
            };
        },
    );
    const { form, own, to, rateText } = value;
    const part = (name) => (next) => setValue((v) => ({ ...v, [name]: typeof next === "function" ? next(v[name]) : next }));
    const [setForm, setOwn, setTo, setRateText] = ["form", "own", "to", "rateText"].map(part);
    const transfer = isTransfer(form);
    const refund = isRefund(form);
    const collecting = form.category === COLLECT; // 收公費：金額是每個人出多少
    const kind = transfer || refund ? form.category : "花費";
    const [reference, setReference] = useState(undefined); // undefined：還在查；null：查不到
    const [error, setError] = useState("");
    const set = (patch) => {
        setError("");
        setForm((f) => ({ ...f, ...patch }));
    };

    const common = [...new Set([local ?? HOME, HOME])];
    const others = Object.keys(CURRENCIES).filter((c) => !common.includes(c));
    const option = (code) => <option key={code} value={code}>{CURRENCIES[code]} {code}</option>;

    const foreign = form.currency !== HOME;
    useEffect(() => {
        if (!foreign) return;
        let live = true;
        referenceRates().then((r) => { if (live) setReference(r); });
        return () => { live = false; };
    }, [foreign]);
    const today = reference?.rates[form.currency];
    const rateDay = reference && formatDay(reference.date).split("（")[0];
    const ownRate = trip.rates?.[form.currency];
    const rate = rateText ?? String(ownRate ?? today ?? "");
    const usingToday = today !== undefined && parseAmount(rate) === today;
    const amount = parseAmount(form.amount);
    const home = amount && toHome({ amount, currency: form.currency }, { [form.currency]: parseAmount(rate) });
    const absorber = form.payer === FUND ? trip.fund?.holder : form.payer;
    const custom = !transfer && own !== null && form.split.length > 1;
    const typed = custom ? Object.fromEntries(form.split.filter((id) => own[id]?.trim()).map((id) => [id, Number(own[id].trim()) === 0 ? 0 : parseAmount(own[id])])) : {};
    const badOwn = Object.values(typed).includes(null);
    const filled = custom && amount && !badOwn ? fillShares(amount, form.split, typed, absorber) : null;
    // 除不盡時說清楚零頭算誰的，才好核對
    const eachText = () => {
        if (transfer || custom || !home || !form.split.length) return "";
        const parts = [...partsOf({ split: form.split }, home, absorber)];
        const least = Math.min(...parts.map(([, n]) => n));
        const [who, most] = parts.find(([, n]) => n > least) ?? [];
        return `・每人 ${formatMoney(least)}${who ? `，${people.find((p) => p.id === who)?.name} 多 ${most - least} 元` : ""}`;
    };

    const toggle = (id) => set({ split: form.split.includes(id) ? form.split.filter((x) => x !== id) : [...form.split, id] });

    const setKind = (next) => {
        if (next === kind) return;
        const category = next === "花費" ? "餐飲" : next;
        if (expense.id) return set({ category });
        // 新增時，換類型就回到該類型的預設人選，避免留下別種類型選的人
        const sides = next === REPAY && repay ? repay : { from: expense.payer, to: other(expense.payer) };
        set({ category, payer: sides.from });
        setTo(sides.to);
    };
    // 兩邊選到同一個人時自動對調
    const pickPayer = (id) => {
        if (id === to) setTo(form.payer === id ? other(id) : form.payer);
        set({ payer: id });
    };
    const pickTo = (id) => {
        if (id === form.payer) set({ payer: to === id ? other(id) : to });
        setTo(id);
    };

    const submit = (e) => {
        e.preventDefault();
        if (!amount || Math.round(amount * 100) < 1) return setError("請填寫金額");
        if (foreign && !parseAmount(rate)) return setError(`請填寫 1 ${form.currency} 等於多少台幣`);
        if ((!transfer || collecting) && !form.split.length) return setError("請至少選一個人");
        if (badOwn) return setError("各自的金額請填數字");
        if (filled?.left) return setError(`各自的金額加起來${filled.left > 0 ? "還差" : "超過"} ${formatMoney(Math.abs(filled.left), form.currency)}`);
        finish();
        saveExpense(
            {
                ...form, title: form.title.trim() || form.category,
                amount: Math.round(amount * 100 * (collecting ? form.split.length : 1)) / 100,
                split: transfer && !collecting ? [to] : form.split, shares: filled?.shares ?? null,
            },
            foreign && parseAmount(rate) !== ownRate ? { [form.currency]: parseAmount(rate) } : null,
        );
        onClose();
    };
    const remove = () => {
        finish();
        const undo = removeExpense(expense.id);
        onClose();
        showToast(`已刪除「${expense.title}」`, undo);
    };

    return (
        <Sheet title={collecting ? (expense.id ? "編輯公費" : COLLECT) : expense.id ? `編輯${kind}` : "記一筆"} onClose={onClose}>
            <form onSubmit={submit} className="form">
                {restored && <DraftNote editing={Boolean(expense.id)} onReset={reset} />}
                {!collecting && <SlideBar label="類型" tabs={people.length > 1 ? KINDS : KINDS.slice(0, 2)} value={kind} onChange={setKind} />}
                {refund && <p className="hint">退回來的錢會從總花費扣掉{people.length > 1 && "，再依分攤的人算回去"}。</p>}
                {collecting && <p className="hint">不算進總花費。之後從公費付的錢會從這裡扣。</p>}
                {transfer && !collecting && <p className="hint">{form.category}不算進總花費，只影響誰該給誰多少。</p>}
                <div className="field-row money-row">
                    <label className="field">
                        <span>{collecting ? "每人出多少" : "金額"}</span>
                        <input className="amount" inputMode="decimal" autoComplete="off" value={form.amount} placeholder="0" maxLength={16}
                            onChange={(e) => set({ amount: e.target.value })} />
                    </label>
                    <label className="field">
                        <span>幣別</span>
                        <select value={form.currency} onChange={(e) => { set({ currency: e.target.value }); setRateText(null); }}>
                            <optgroup label="常用">{common.map(option)}</optgroup>
                            <optgroup label="其他幣別">{others.map(option)}</optgroup>
                        </select>
                    </label>
                </div>
                {foreign && (
                    <div className="field">
                        <label className="rate">
                            <span>1 {form.currency} ＝</span>
                            <input inputMode="decimal" autoComplete="off" value={rate} placeholder="匯率" maxLength={12}
                                onChange={(e) => setRateText(e.target.value)} />
                            <span>台幣</span>
                        </label>
                        {usingToday && <p className="hint">{rateDay} 的參考匯率（{reference.source}），可以改成你換錢或刷卡的匯率。</p>}
                        {today !== undefined && !usingToday && (
                            <button type="button" className="btn use-rate" onClick={() => setRateText(String(today))}>
                                <RefreshCw size={16} />改用 {rateDay} 的參考匯率 {today}
                            </button>
                        )}
                        {!rate && today === undefined && <p className="hint" role="status">{reference === undefined ? "正在查匯率…" : "查不到參考匯率，請自己填。"}</p>}
                        <p className="hint">{home ? `${collecting ? "每人" : ""}約 ${formatMoney(home)}。` : ""}改匯率會套用到這趟所有的{CURRENCIES[form.currency]}花費。</p>
                    </div>
                )}
                <label className="field">
                    <span>{transfer ? "備註（選填）" : refund ? "退了什麼（選填）" : "買了什麼（選填）"}</span>
                    <input value={form.title} maxLength={60} placeholder={transfer ? collecting ? "例如：第一次收" : "例如：換現金" : refund ? "例如：取消的門票" : "例如：一蘭拉麵"} onChange={(e) => set({ title: e.target.value })} />
                </label>
                {kind === "花費" && <fieldset className="field">
                    <legend>分類</legend>
                    <div className="chips">
                        {EXPENSE_CATEGORIES.map((c) => (
                            <label key={c}>
                                <input type="radio" name="category" checked={form.category === c} onChange={() => set({ category: c })} />
                                <span><ExpenseIcon name={c} />{c}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>}
                {transfer && !collecting && [[form.payer, pickPayer], [to, pickTo]].map(([value, pick], i) => (
                    <fieldset key={WHO[form.category][i]} className="field">
                        <legend>{WHO[form.category][i]}</legend>
                        <div className="chips">
                            {people.map((p) => (
                                <label key={p.id}>
                                    <input type="radio" name={`side${i}`} checked={value === p.id} onChange={() => pick(p.id)} />
                                    <span>{p.name}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                ))}
                {(!transfer || collecting) && people.length > 1 && (
                    <>
                        {!collecting && <fieldset className="field">
                            <legend>{refund ? "錢退給誰" : "誰付的"}</legend>
                            <div className="chips">
                                {payers.map((p) => (
                                    <label key={p.id}>
                                        <input type="radio" name="payer" checked={form.payer === p.id} onChange={() => set({ payer: p.id })} />
                                        <span>{p.name}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>}
                        <fieldset className="field">
                            <legend>{collecting ? "哪些人出" : refund ? "當初哪些人分攤" : "哪些人分攤"}{eachText()}</legend>
                            <div className="chips">
                                {people.map((p) => (
                                    <label key={p.id}>
                                        <input type="checkbox" checked={form.split.includes(p.id)} onChange={() => toggle(p.id)} />
                                        <span>{p.name}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        {collecting && home && form.split.length > 0 && <p className="hint">這次一共收 {formatMoney(amount * form.split.length, form.currency)}。</p>}
                        {!collecting && form.split.length > 1 && (
                            <div className="field">
                                <SlideBar label="怎麼分" tabs={SPLITS} value={own ? "own" : "even"} onChange={(id) => { setError(""); setOwn(id === "own" ? {} : null); }} />
                                {custom && (
                                    <>
                                        <ul className="own-amounts">
                                            {people.filter((p) => form.split.includes(p.id)).map((p) => (
                                                <li key={p.id}>
                                                    <label>
                                                        <span>{p.name}</span>
                                                        <input inputMode="decimal" autoComplete="off" maxLength={16} value={own[p.id] ?? ""}
                                                            placeholder={filled && typed[p.id] === undefined && filled.shares[p.id] !== undefined ? String(filled.shares[p.id]) : "0"}
                                                            onChange={(e) => { setError(""); setOwn({ ...own, [p.id]: e.target.value }); }} />
                                                        <span>{form.currency}</span>
                                                    </label>
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="hint" role="status">
                                            {!amount ? "先填上面的總金額。" : badOwn ? "請填數字。"
                                                : filled.left > 0 ? `還差 ${formatMoney(filled.left, form.currency)}。`
                                                    : filled.left < 0 ? `超過 ${formatMoney(-filled.left, form.currency)}。` : Object.keys(typed).length === form.split.length ? "加起來剛好。" : "沒填的人會平分剩下的錢。"}
                                        </p>
                                    </>
                                )}
                            </div>
                        )}
                    </>
                )}
                <label className="field">
                    <span>日期</span>
                    <input type="date" required value={form.date} onChange={(e) => set({ date: e.target.value })} />
                </label>
                {error && <p className="error" role="alert">{error}</p>}
                {expense.id && kind === "花費" && (
                    <button type="button" className="btn" onClick={onRefund}><Undo2 size={18} />這筆有退款</button>
                )}
                <div className="form-actions">
                    {expense.id && <button type="button" className="btn danger" onClick={remove}><Trash2 size={18} />刪除</button>}
                    <button className="btn primary">{expense.id ? "儲存" : "記下來"}</button>
                </div>
            </form>
        </Sheet>
    );
}
