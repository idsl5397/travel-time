import { useState } from "react";
import { ArrowRight, Check, ChevronRight, PiggyBank, Plus } from "lucide-react";
import ExpenseForm from "../components/ExpenseForm.jsx";
import FundSheet from "../components/FundSheet.jsx";
import Cat from "../components/Cat.jsx";
import { ExpenseIcon } from "../components/Icons.jsx";
import { localCurrency } from "../lib/currency.js";
import { formatDay, toISODate } from "../lib/date.js";
import { COLLECT, FUND, HOME, LEND, REFUND, REPAY, formatMoney, isRefund, isTransfer, settle, spent, summarize, toHome, withPeople } from "../lib/money.js";
import { removeExpense, saveExpense, useAccount } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

export default function MoneyTab({ trip, data }) {
    const { user } = useAccount();
    const [editing, setEditing] = useState(null);
    const [managing, setManaging] = useState(false); // 公費設定
    const me = user?.id ?? "me";
    const members = data.members.filter((m) => m.tripId === trip.id);
    const owner = members.find((m) => m.role === "owner")?.userId ?? me;
    const expenses = data.expenses.filter((e) => e.tripId === trip.id);
    const { fund } = trip;
    const { total, people, missing, fund: pot } = summarize(expenses, trip.rates, owner, fund);
    const transfers = settle(people);

    const name = (id) => {
        if (id === me) return "你";
        if (id === FUND) return "公費";
        return members.find((m) => m.userId === id)?.name || trip.former?.[id] || "旅伴";
    };
    const rows = expenses.map((e) => withPeople(e, owner));
    // 自己排第一；編輯舊帳時，已離開的旅伴也要選得到
    const choices = (extra = []) => [...new Set([me, ...members.map((m) => m.userId), ...extra])].filter((id) => id !== FUND).map((id) => ({ id, name: name(id) }));
    const together = members.length > 1 || people.size > 1;
    const mine = people.get(me) ?? { paid: 0, share: 0 };

    const newest = [...rows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const days = [...new Set(rows.map((e) => e.date))].sort().reverse();

    const potUsed = rows.some((e) => e.payer === FUND);
    const payers = (list) => ((fund && !fund.closed) || editing?.payer === FUND ? [{ id: FUND, name: "公費" }, ...list] : list);
    const everyone = members.length ? members.map((m) => m.userId) : [me];

    const today = toISODate();
    const defaultDay = today > trip.endDate ? trip.endDate : today;
    const add = async () => {
        // 判斷不出當地幣別（例如沒填目的地）時，沿用上一筆
        const local = await localCurrency(trip);
        const last = newest.find((e) => !isTransfer(e));
        const fromPot = fund && !fund.closed && pot.left > 0; // 公費還有錢時，預設從公費付
        setEditing({
            tripId: trip.id, payer: fromPot ? FUND : me, split: everyone,
            local, repay: transfers.find((t) => t.from === me) ?? transfers.find((t) => t.to === me) ?? transfers[0], currency: local ?? last?.currency ?? HOME, date: defaultDay,
        });
    };
    // 先帶入原本那筆的內容，退一部分的話再改金額
    const collect = async () => {
        const last = newest.find((e) => e.category === COLLECT);
        setManaging(false);
        setEditing({
            tripId: trip.id, category: COLLECT, payer: FUND, split: everyone, currency: last?.currency ?? HOME,
            local: await localCurrency(trip), date: defaultDay,
        });
    };
    const refund = ({ title, category, amount, currency, payer, split, shares, local }) => setEditing({
        tripId: trip.id, category: REFUND, title: title === category ? "" : title, amount, currency, payer, split, shares, local, date: defaultDay,
    });
    const moved = (e) => `${name(e.payer)}${e.category === LEND ? "借給" : "還給"}${name(e.split[0])}`;
    const shared = (e) => (e.split.length === 1 ? `算${name(e.split[0])}的` : `${e.split.length} 人${e.shares ? "各自金額" : "分"}`);
    const describe = (e) => {
        if (e.category === COLLECT) return `每人出 ${formatMoney(e.amount / e.split.length, e.currency)}`;
        if (isTransfer(e)) return e.title === e.category ? `${e.category}・不算花費` : `${moved(e)}・不算花費`;
        if (isRefund(e)) return `退給${name(e.payer)}・${shared(e)}`;
        return `${name(e.payer)}付・${shared(e)}`;
    };
    const edit = async (e) => setEditing({ ...e, local: await localCurrency(trip) });
    const repay = ({ from, to, amount }) => {
        const id = saveExpense({
            tripId: trip.id, title: REPAY, category: REPAY, amount, currency: HOME, payer: from, split: [to], date: toISODate(),
        });
        showToast(`已記下${name(from)}還給${name(to)} ${formatMoney(amount)}`, () => removeExpense(id));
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

            {together && (
                <section className={`fund ${fund ? "" : "off"}`}>
                    <button type="button" className="fund-info" onClick={() => setManaging(true)}>
                        <PiggyBank size={24} aria-hidden="true" />
                        {!fund ? <span><b>開公費</b><small>大家先各出一筆，共同花費從這裡付</small></span> : (
                            <span>
                                <b>{fund.closed ? "公費已結算" : pot.left < 0 ? `公費不夠 ${formatMoney(-pot.left)}` : `公費還剩 ${formatMoney(pot.left)}`}</b>
                                <small>{fund.closed ? "已算進下面的結算" : pot.left < 0 ? `${name(fund.holder)}先墊・收了 ${formatMoney(pot.in)}` : `${name(fund.holder)}保管・收了 ${formatMoney(pot.in)}`}</small>
                            </span>
                        )}
                        <ChevronRight size={20} aria-hidden="true" />
                    </button>
                    {fund && !fund.closed && <button type="button" className="btn" onClick={collect}>收公費</button>}
                </section>
            )}

            {together && expenses.length > 0 && (
                <section className="pack-group settle">
                    <h2>結算{fund && !fund.closed && potUsed && <small>不含公費</small>}</h2>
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
                const sum = list.reduce((n, e) => n + (spent(e, trip.rates) ?? 0), 0);
                return (
                    <section key={day} className="pack-group">
                        <h2>{formatDay(day)}{sum !== 0 && <span>{formatMoney(sum)}</span>}</h2>
                        <ul className="expenses">
                            {list.map((e) => (
                                <li key={e.id}>
                                    <button type="button" onClick={() => edit(e)}>
                                        <ExpenseIcon name={e.category} badge />
                                        <span className="what">
                                            <b>{isTransfer(e) && e.category !== COLLECT && e.title === e.category ? moved(e) : e.title}</b>
                                            {together && <small>{describe(e)}</small>}
                                        </span>
                                        <span className="cost">
                                            <b>{formatMoney(isRefund(e) ? -e.amount : e.amount, e.currency)}</b>
                                            {e.currency !== HOME && <small>{toHome(e, trip.rates) === null ? "缺匯率" : formatMoney(isTransfer(e) ? toHome(e, trip.rates) : spent(e, trip.rates))}</small>}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                );
            })}
            {transfers.length > 0 && <p className="hint">「已付清」只是記下來，不會真的轉帳。</p>}

            {expenses.length > 0 && <button type="button" className="fab" onClick={add} aria-label="記一筆"><Plus size={28} /></button>}
            {editing && (
                <ExpenseForm key={editing.id ?? "new"} trip={trip} expense={editing} onRefund={() => refund(editing)} people={choices([editing.payer, ...editing.split])} payers={payers(choices([editing.payer, ...editing.split]))} onClose={() => setEditing(null)} />
            )}
            {managing && (
                <FundSheet trip={trip} pot={pot} used={potUsed} people={choices([fund?.holder ?? me, ...pot.people.keys()])} me={me}
                    onClose={() => setManaging(false)} onCollect={collect} />
            )}
        </>
    );
}
