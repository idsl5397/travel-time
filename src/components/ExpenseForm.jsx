import { useEffect, useState } from "react";
import { RefreshCw, Trash2, Undo2 } from "lucide-react";
import Sheet from "./Sheet.jsx";
import SlideBar from "./SlideBar.jsx";
import { ExpenseIcon } from "./Icons.jsx";
import { formatDay } from "../lib/date.js";
import { CURRENCIES, EXPENSE_CATEGORIES, HOME, LEND, REFUND, REPAY, formatMoney, isRefund, isTransfer, parseAmount, shareOut, toHome } from "../lib/money.js";
import { referenceRates } from "../lib/rates.js";
import { removeExpense, saveExpense } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

/** people：可以選的人 [{ id, name }]；expense 有 id 是編輯，沒有是新增；expense.local 是當地幣別，用來排選單；expense.repay 是建議的還款對象 { from, to }；onRefund：替正在編輯的花費記退款 */
const KINDS = ["花費", REFUND, LEND, REPAY].map((id) => ({ id, label: id }));
const WHO = { [LEND]: ["誰借出", "借給誰"], [REPAY]: ["誰還錢", "還給誰"] };

export default function ExpenseForm({ trip, expense: { local, repay, ...expense }, people, onClose, onRefund }) {
    const [form, setForm] = useState(() => ({ category: "餐飲", ...expense, title: expense.title === expense.category ? "" : expense.title ?? "", amount: String(expense.amount ?? "") }));
    const transfer = isTransfer(form);
    const refund = isRefund(form);
    const kind = transfer || refund ? form.category : "花費";
    const other = (id) => people.find((p) => p.id !== id)?.id;
    const [to, setTo] = useState(() => (isTransfer(expense) ? expense.split[0] : other(expense.payer)));
    const [rateText, setRateText] = useState(null); // null：沒動過，用旅程的匯率，沒有就用參考匯率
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
    // 除不盡時說清楚零頭算誰的，才好核對
    const eachText = () => {
        if (transfer || !home || !form.split.length) return "";
        const parts = [...shareOut(home, form.split, form.payer)];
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
        if (!transfer && !form.split.length) return setError("請至少選一個人");
        saveExpense(
            { ...form, title: form.title.trim() || form.category, amount: Math.round(amount * 100) / 100, split: transfer ? [to] : form.split },
            foreign && parseAmount(rate) !== ownRate ? { [form.currency]: parseAmount(rate) } : null,
        );
        onClose();
    };
    const remove = () => {
        const undo = removeExpense(expense.id);
        onClose();
        showToast(`已刪除「${expense.title}」`, undo);
    };

    return (
        <Sheet title={expense.id ? `編輯${kind}` : "記一筆"} onClose={onClose}>
            <form onSubmit={submit} className="form">
                <SlideBar label="類型" tabs={people.length > 1 ? KINDS : KINDS.slice(0, 2)} value={kind} onChange={setKind} />
                {refund && <p className="hint">退回來的錢會從總花費扣掉{people.length > 1 && "，再依分攤的人算回去"}。</p>}
                {transfer && <p className="hint">{form.category}不算進總花費，只影響誰該給誰多少。</p>}
                <div className="field-row money-row">
                    <label className="field">
                        <span>金額</span>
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
                        <p className="hint">{home ? `約 ${formatMoney(home)}。` : ""}改匯率會套用到這趟所有的{CURRENCIES[form.currency]}花費。</p>
                    </div>
                )}
                <label className="field">
                    <span>{transfer ? "備註（選填）" : refund ? "退了什麼（選填）" : "買了什麼（選填）"}</span>
                    <input value={form.title} maxLength={60} placeholder={transfer ? "例如：換現金" : refund ? "例如：取消的門票" : "例如：一蘭拉麵"} onChange={(e) => set({ title: e.target.value })} />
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
                {transfer && [[form.payer, pickPayer], [to, pickTo]].map(([value, pick], i) => (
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
                {!transfer && people.length > 1 && (
                    <>
                        <fieldset className="field">
                            <legend>{refund ? "錢退給誰" : "誰付的"}</legend>
                            <div className="chips">
                                {people.map((p) => (
                                    <label key={p.id}>
                                        <input type="radio" name="payer" checked={form.payer === p.id} onChange={() => set({ payer: p.id })} />
                                        <span>{p.name}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <fieldset className="field">
                            <legend>{refund ? "當初哪些人分攤" : "哪些人分攤"}{eachText()}</legend>
                            <div className="chips">
                                {people.map((p) => (
                                    <label key={p.id}>
                                        <input type="checkbox" checked={form.split.includes(p.id)} onChange={() => toggle(p.id)} />
                                        <span>{p.name}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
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
