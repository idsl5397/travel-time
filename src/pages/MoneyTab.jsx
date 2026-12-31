import { useState } from "react";
import { ArrowRight, Check, Plus, X } from "lucide-react";
import ExpenseForm from "../components/ExpenseForm.jsx";
import Cat from "../components/Cat.jsx";
import { ExpenseIcon } from "../components/Icons.jsx";
import { localCurrency } from "../lib/currency.js";
import { formatDay, toISODate } from "../lib/date.js";
import { HOME, REPAY, formatMoney, settle, summarize, toHome, withPeople } from "../lib/money.js";
import { removeExpense, saveExpense, useAccount } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

export default function MoneyTab({ trip, data }) {
    const { user } = useAccount();
    const [editing, setEditing] = useState(null);
    const me = user?.id ?? "me";
    const members = data.members.filter((m) => m.tripId === trip.id);
    const owner = members.find((m) => m.role === "owner")?.userId ?? me;
    const expenses = data.expenses.filter((e) => e.tripId === trip.id);
    const { total, people, missing } = summarize(expenses, trip.rates, owner);
    const transfers = settle(people);

    const name = (id) => {
        if (id === me) return "你";
        return members.find((m) => m.userId === id)?.name || trip.former?.[id] || "旅伴";
    };
    const rows = expenses.map((e) => withPeople(e, owner));
    // 自己排第一；編輯舊帳時，已離開的旅伴也要選得到
    const choices = (extra = []) => [...new Set([me, ...members.map((m) => m.userId), ...extra])].map((id) => ({ id, name: name(id) }));
    const together = members.length > 1 || people.size > 1;
    const mine = people.get(me) ?? { paid: 0, share: 0 };

    const newest = [...rows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const days = [...new Set(rows.map((e) => e.date))].sort().reverse();

    const add = async () => {
        const today = toISODate();
        // 判斷不出當地幣別（例如沒填目的地）時，沿用上一筆
        const local = await localCurrency(trip);
        const last = newest.find((e) => e.category !== REPAY);
        setEditing({
            tripId: trip.id, payer: me, split: members.length ? members.map((m) => m.userId) : [me],
            local, currency: local ?? last?.currency ?? HOME, date: today > trip.endDate ? trip.endDate : today,
        });
    };
    const edit = async (e) => setEditing({ ...e, local: await localCurrency(trip) });
    const repay = ({ from, to, amount }) => {
        const id = saveExpense({
            tripId: trip.id, title: REPAY, category: REPAY, amount, currency: HOME, payer: from, split: [to], date: toISODate(),
        });
        showToast(`已記下${name(from)}付給${name(to)} ${formatMoney(amount)}`, () => removeExpense(id));
    };

    return (
        <>
            {expenses.length === 0 ? (
                <div className="empty slim">
                    <Cat size={130} pose="coin" />
                    <h2>還沒有花費</h2>
                    <p>{together ? "記下誰付了什麼，最後會算好誰該給誰多少。" : "記下這趟花了什麼。邀請旅伴後，還能一起分帳。"}</p>
                    <button type="button" className="btn primary" onClick={add}><Plus size={18} />記一筆</button>
                </div>
            ) : (
                <section className="pack-hero money-hero">
                    <Cat size={92} pose={together && !transfers.length && !missing.length ? "cheer" : "coin"} />
                    <div>
                        <span>這趟總共花了</span>
                        <strong>{formatMoney(total)}</strong>
                        {together && <p>你的份 {formatMoney(mine.share)}<br />你先付了 {formatMoney(mine.paid)}</p>}
                    </div>
                </section>
            )}

            {missing.length > 0 && (
                <button type="button" className="notice missing" onClick={() => edit(withPeople(missing[0], owner))}>
                    有 {missing.length} 筆外幣還沒填匯率，沒有算進來。點這裡補上
                </button>
            )}

            {together && expenses.length > 0 && (
                <section className="pack-group settle">
                    <h2>結算</h2>
                    {transfers.length === 0 ? <p className="settled"><Check size={20} />{missing.length ? "已換算的部分都結清了" : "大家都結清了"}</p> : (
                        <ul>
                            {transfers.map((t) => (
                                <li key={`${t.from}${t.to}`} className={t.from === me || t.to === me ? "me" : undefined}>
                                    <p><b>{name(t.from)}</b><ArrowRight size={16} aria-label="付給" /><b>{name(t.to)}</b><strong>{formatMoney(t.amount)}</strong></p>
                                    <button type="button" className="btn" onClick={() => repay(t)}>已付清</button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {days.map((day) => {
                const list = newest.filter((e) => e.date === day);
                const sum = list.reduce((n, e) => n + (e.category === REPAY ? 0 : toHome(e, trip.rates) ?? 0), 0);
                return (
                    <section key={day} className="pack-group">
                        <h2>{formatDay(day)}{sum > 0 && <span>{formatMoney(sum)}</span>}</h2>
                        <ul className="expenses">
                            {list.map((e) => (e.category === REPAY ? (
                                <li key={e.id} className="done">
                                    <p className="repaid">{name(e.payer)}付給{name(e.split[0])} {formatMoney(e.amount)}</p>
                                    <button type="button" className="icon-btn" aria-label="刪除這筆還款"
                                        onClick={() => showToast("已刪除還款紀錄", removeExpense(e.id))}><X size={18} /></button>
                                </li>
                            ) : (
                                <li key={e.id}>
                                    <button type="button" onClick={() => edit(e)}>
                                        <ExpenseIcon name={e.category} badge />
                                        <span className="what">
                                            <b>{e.title}</b>
                                            {together && <small>{name(e.payer)}付・{e.split.length > 1 ? `${e.split.length} 人分` : `算${name(e.split[0])}的`}</small>}
                                        </span>
                                        <span className="cost">
                                            <b>{formatMoney(e.amount, e.currency)}</b>
                                            {e.currency !== HOME && <small>{toHome(e, trip.rates) === null ? "缺匯率" : formatMoney(toHome(e, trip.rates))}</small>}
                                        </span>
                                    </button>
                                </li>
                            )))}
                        </ul>
                    </section>
                );
            })}
            {transfers.length > 0 && <p className="hint">「已付清」只是記下來，不會真的轉帳。</p>}

            {expenses.length > 0 && <button type="button" className="fab" onClick={add} aria-label="記一筆"><Plus size={28} /></button>}
            {editing && (
                <ExpenseForm trip={trip} expense={editing} people={choices([editing.payer, ...editing.split])} onClose={() => setEditing(null)} />
            )}
        </>
    );
}
