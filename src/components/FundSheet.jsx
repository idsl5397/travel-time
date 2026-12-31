import { useState } from "react";
import Sheet from "./Sheet.jsx";
import { formatMoney } from "../lib/money.js";
import { saveTrip } from "../lib/store.js";

/** 公費設定。pot 是 summarize 算出的公費帳；used 代表已經有公費的紀錄，不能直接關掉 */
export default function FundSheet({ trip, pot, used, people, me, onClose, onCollect }) {
    const { fund } = trip;
    const [holder, setHolder] = useState(fund?.holder ?? me);
    const save = (next) => saveTrip({ ...trip, fund: next });
    const name = (id) => people.find((p) => p.id === id)?.name ?? "旅伴";
    const pick = (id) => {
        setHolder(id);
        if (fund) save({ ...fund, holder: id });
    };
    const start = () => {
        save({ holder, closed: false });
        onCollect();
    };
    const toggle = () => {
        save({ ...fund, closed: !fund.closed });
        onClose();
    };

    return (
        <Sheet title="公費" onClose={onClose}>
            <div className="form">
                {!fund && <p>大家先各出一筆錢，共同的花費從公費付，不用每筆記誰先墊。最後結算時，剩下的錢會依每個人用掉多少退回去。</p>}
                <fieldset className="field">
                    <legend>誰保管</legend>
                    <div className="chips">
                        {people.map((p) => (
                            <label key={p.id}>
                                <input type="radio" name="holder" checked={holder === p.id} onChange={() => pick(p.id)} />
                                <span>{p.name}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>
                {fund && pot.people.size > 0 && (
                    <table className="fund-table">
                        <thead><tr><th></th><th>出了</th><th>用了</th><th>剩下</th></tr></thead>
                        <tbody>
                            {[...pot.people].map(([id, p]) => (
                                <tr key={id}><th>{name(id)}</th><td>{formatMoney(p.put)}</td><td>{formatMoney(p.used)}</td><td>{formatMoney(p.put - p.used)}</td></tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {!fund && <button type="button" className="btn primary" onClick={start}>開始收公費</button>}
                {fund && !fund.closed && (
                    <>
                        {used && <p className="hint">旅程結束後再結算。{pot.left >= 0 ? `剩下的 ${formatMoney(pot.left)} 由${name(holder)}退回，` : `${name(holder)}先墊的 ${formatMoney(-pot.left)} 由大家補，`}會和其他花費一起算成最少次的轉帳。</p>}
                        {used
                            ? <button type="button" className="btn primary" onClick={toggle}>結算公費</button>
                            : <button type="button" className="btn danger" onClick={() => { save(null); onClose(); }}>不用公費了</button>}
                    </>
                )}
                {fund?.closed && <button type="button" className="btn" onClick={toggle}>重新打開公費</button>}
            </div>
        </Sheet>
    );
}
