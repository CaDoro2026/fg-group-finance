
(function () {
'use strict';

let wallets = [];
let moves = [];
let cashRows = [];
let moveId = null;
let busy = false;

const oldDashboard = renderDashboard;

async function readRows(table) {
    let rows = [];
    let offset = 0;

    while (true) {
        const {data, error} = await db
            .from(table)
            .select('*')
            .order('id')
            .range(offset, offset + 499);

        if (error) throw error;

        rows.push(...(data || []));

        if (!data || data.length < 500) break;

        offset += 500;
    }

    return rows;
}

async function loadWallets() {
    const result = await Promise.all([
        readRows('fg_wallets'),
        readRows('fg_wallet_transfers'),
        readRows('fg_cash_operations')
    ]);

    wallets = result[0];
    moves = result[1];
    cashRows = result[2];
}

function walletName(id) {
    return wallets.find(w =>
        same(w.id,id)
    )?.name || 'Не указана';
}

function walletCode(code) {
    return wallets.find(w =>
        w.code === code
    )?.id;
}

function defaultWallet(method) {
    const m = String(method || '').toLowerCase();

    return walletCode(
        m.includes('банк') ||
        m.includes('карт') ||
        m === 'bank' ||
        m === 'card'
        ? 'main_bank'
        : 'main_cash'
    );
}

function ledger() {
    const rows = [];

    operations.forEach(o => {
        const amount = n(o.paid_amount);

        if (!amount) return;

        if (!['income','expense']
            .includes(o.operation_type)) return;

        rows.push({
            date:o.operation_date,
            wallet:o.fg_wallet_id ||
                defaultWallet(o.payment_method),
            amount:o.operation_type === 'income'
                ? amount : -amount,
            kind:o.operation_type,
            project:o.project_id
                ? projectName(o.project_id)
                : 'Без объекта',
            description:o.description || '',
            source:'project',
            id:o.id
        });
    });

    cashRows.forEach(o => {
        const wallet = o.fg_wallet_id ||
            defaultWallet(o.payment_method);

        if (o.operation_type === 'transfer') {
            rows.push({
                date:o.operation_date,
                wallet:wallet,
                amount:-n(o.amount),
                kind:'transfer_out',
                description:o.description || '',
                source:'legacy',
                id:o.id
            });

            rows.push({
                date:o.operation_date,
                wallet:defaultWallet(o.target_method),
                amount:n(o.amount),
                kind:'transfer_in',
                description:o.description || '',
                source:'legacy',
                id:o.id
            });

        } else {
            rows.push({
                date:o.operation_date,
                wallet:wallet,
                amount:o.operation_type === 'income'
                    ? n(o.amount) : -n(o.amount),
                kind:o.operation_type,
                description:o.description || o.category,
                source:'cash',
                id:o.id
            });
        }
    });

    moves.forEach(o => {
        rows.push({
            date:o.operation_date,
            wallet:o.from_wallet_id,
            amount:-n(o.amount),
            kind:'transfer_out',
            description:o.description || '',
            source:'move',
            id:o.id
        });

        rows.push({
            date:o.operation_date,
            wallet:o.to_wallet_id,
            amount:n(o.amount),
            kind:'transfer_in',
            description:o.description || '',
            source:'move',
            id:o.id
        });
    });

    return rows;
}

function balance(id, rows = ledger()) {
    return round(rows
        .filter(o => same(o.wallet,id))
        .reduce((s,o) => s + o.amount,0));
}

function options() {
    return wallets.map(w =>
        `<option value="${Number(w.id)}">
            ${esc(w.name)}
        </option>`
    ).join('');
}

function walletPanel() {
    const main = wallets
        .filter(w => w.wallet_type !== 'advance')
        .reduce((s,w) => s + balance(w.id),0);

    const received = operations
        .filter(o =>
            o.operation_type === 'income' &&
            o.project_id != null
        )
        .reduce((s,o) => s+n(o.paid_amount),0);

    return `
    <div class="panel">
        <h3>ВСЕ ПОСТУПЛЕНИЯ ПО ОБЪЕКТАМ</h3>
        <h2>${money(received)}</h2>
        <small>Информационная сумма</small>
    </div>

    <div class="panel">
        <h3>ГЛАВНАЯ КАССА FG GROUP</h3>
        <h1>${money(main)}</h1>

        <div style="display:grid;
            grid-template-columns:repeat(
                auto-fit,minmax(180px,1fr)
            );gap:12px">

            ${wallets.map(w => `
                <div style="padding:15px;
                    border:1px solid #ccc;
                    border-radius:10px">

                    <strong>${esc(w.name)}</strong>

                    <h2>${money(balance(w.id))}</h2>

                    ${w.wallet_type === 'advance'
                        ? `<button onclick="
                            renameWallet(${Number(w.id)})
                          ">Изменить название</button>`
                        : ''}
                </div>
            `).join('')}
        </div>

        <br>

        <button onclick="showPage('cash')">
            Управление кассами
        </button>
    </div>`;
}

window.renameWallet = async function(id) {
    const w = wallets.find(x => same(x.id,id));

    if (!w || w.wallet_type !== 'advance') return;

    const name = prompt('Название кассы',w.name);

    if (!name || !name.trim()) return;

    const {error} = await db
        .from('fg_wallets')
        .update({name:name.trim()})
        .eq('id',id);

    if (error) {
        alert(error.message);
        return;
    }

    await loadWallets();
    renderPage();
};

function moveForm() {
    return `
    <div class="panel" id="walletMoveForm">
        <h3>Перемещение между кассами</h3>

        <label>Дата</label>
        <input type="date"
            id="wmDate" value="${today()}">

        <label>Из какой кассы</label>
        <select id="wmFrom">${options()}</select>

        <label>В какую кассу</label>
        <select id="wmTo">${options()}</select>

        <label>Сумма AZN</label>
        <input id="wmAmount"
            type="number" min="0.01" step="0.01">

        <label>Причина / назначение</label>
        <input id="wmDescription"
            placeholder="Выдача под отчёт">

        <br><br>

        <button onclick="saveWalletMove()">
            Сохранить перемещение
        </button>

        <button onclick="renderCash()">
            Отмена
        </button>
    </div>`;
}

window.saveWalletMove = async function() {
    if (busy) return;

    const payload = {
        operation_date:val('wmDate'),
        from_wallet_id:Number(val('wmFrom')),
        to_wallet_id:Number(val('wmTo')),
        amount:round(n(val('wmAmount'))),
        description:val('wmDescription')
    };

    if (!payload.operation_date ||
        payload.amount <= 0) {
        alert('Укажите дату и сумму');
        return;
    }

    if (payload.from_wallet_id ===
        payload.to_wallet_id) {
        alert('Выберите разные кассы');
        return;
    }

    busy = true;

    try {
        await loadWallets();

        const test = ledger().filter(o =>
            !(o.source === 'move' &&
              same(o.id,moveId))
        );

        test.push({
            wallet:payload.from_wallet_id,
            amount:-payload.amount
        });

        test.push({
            wallet:payload.to_wallet_id,
            amount:payload.amount
        });

        if (wallets.some(w =>
            balance(w.id,test) <
            Math.min(0,balance(w.id))
        )) {
            throw new Error(
                'Недостаточно средств в кассе'
            );
        }

        const query = moveId === null
            ? db.from('fg_wallet_transfers')
                .insert(payload)
            : db.from('fg_wallet_transfers')
                .update(payload)
                .eq('id',moveId);

        const {error} = await query;

        if (error) throw error;

        moveId = null;
        await renderCash();

    } catch(e) {
        alert(e.message);
    } finally {
        busy = false;
    }
};

window.editWalletMove = function(id) {
    const o = moves.find(x => same(x.id,id));

    if (!o) return;

    moveId = o.id;

    el('wmDate').value = o.operation_date;
    el('wmFrom').value = o.from_wallet_id;
    el('wmTo').value = o.to_wallet_id;
    el('wmAmount').value = o.amount;
    el('wmDescription').value =
        o.description || '';

    el('walletMoveForm').scrollIntoView({
        behavior:'smooth'
    });
};

window.deleteWalletMove = async function(id) {
    if (busy) return;

    if (!confirm('Удалить перемещение?')) return;

    busy = true;

    try {
        await loadWallets();

        const test = ledger().filter(o =>
            !(o.source === 'move' &&
              same(o.id,id))
        );

        if (wallets.some(w =>
            balance(w.id,test) <
            Math.min(0,balance(w.id))
        )) {
            throw new Error(
                'Удаление создаст недостаток средств'
            );
        }

        const {error} = await db
            .from('fg_wallet_transfers')
            .delete()
            .eq('id',id);

        if (error) throw error;

        await renderCash();

    } catch(e) {
        alert(e.message);
    } finally {
        busy = false;
    }
};

function moveHistory() {
    return `
    <div class="panel">
        <h3>История перемещений</h3>

        <div style="overflow:auto">
        <table>
            <thead>
                <tr>
                    <th>Дата</th>
                    <th>Откуда</th>
                    <th>Куда</th>
                    <th>Сумма</th>
                    <th>Причина</th>
                    <th>Действия</th>
                </tr>
            </thead>
            <tbody>
                ${[...moves].reverse().map(o => `
                    <tr>
                        <td>${esc(o.operation_date)}</td>
                        <td>${esc(walletName(
                            o.from_wallet_id
                        ))}</td>
                        <td>${esc(walletName(
                            o.to_wallet_id
                        ))}</td>
                        <td>${money(o.amount)}</td>
                        <td>${esc(o.description || '')}</td>
                        <td>
                            <button onclick="
                                editWalletMove(${Number(o.id)})
                            ">Изменить</button>

                            <button onclick="
                                deleteWalletMove(${Number(o.id)})
                            ">Удалить</button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
        </div>
    </div>`;
}

function employeeForm() {
    return `
    <div class="panel">
        <h3>Отчёт подотчётного лица</h3>

        <label>Сотрудник</label>
        <select id="wrWallet">
            ${wallets
                .filter(w => w.wallet_type === 'advance')
                .map(w => `
                    <option value="${Number(w.id)}">
                        ${esc(w.name)}
                    </option>
                `).join('')}
        </select>

        <label>Дата с</label>
        <input type="date" id="wrFrom"
            value="${today().slice(0,7)}-01">

        <label>Дата по</label>
        <input type="date" id="wrTo"
            value="${today()}">

        <button onclick="walletReport()">
            Показать отчёт
        </button>

        <button onclick="walletExcel()">
            Excel
        </button>

        <div id="wrResult"></div>
    </div>`;
}

function reportInfo() {
    const id = val('wrWallet');
    const from = val('wrFrom');
    const to = val('wrTo');

    if (!id || !from || !to || from > to) {
        throw new Error('Проверьте период отчёта');
    }

    const all = ledger().filter(o =>
        same(o.wallet,id)
    );

    const opening = round(all
        .filter(o => o.date < from)
        .reduce((s,o) => s+o.amount,0));

    const rows = all.filter(o =>
        o.date >= from && o.date <= to
    ).sort((a,b) =>
        a.date.localeCompare(b.date)
    );

    const total = kind => round(rows
        .filter(o => o.kind === kind)
        .reduce((s,o) => s+Math.abs(o.amount),0));

    const closing = round(opening +
        rows.reduce((s,o) => s+o.amount,0));

    return {
        name:walletName(id),
        from,to,rows,
        opening,
        issued:total('transfer_in'),
        spent:total('expense'),
        returned:total('transfer_out'),
        income:total('income'),
        closing
    };
}

function kindName(kind) {
    return ({
        transfer_in:'Получено переводом',
        transfer_out:'Отправлено переводом',
        expense:'Расход',
        income:'Поступление'
    })[kind] || kind;
}

window.walletReport = function() {
    try {
        const r = reportInfo();

        el('wrResult').innerHTML = `
        <h3>${esc(r.name)}</h3>

        <p>Остаток на начало:
            <b>${money(r.opening)}</b></p>

        <p>Получено переводами:
            <b>${money(r.issued)}</b></p>

        <p>Потрачено:
            <b>${money(r.spent)}</b></p>

        <p>Отправлено переводами:
            <b>${money(r.returned)}</b></p>

        <p>Прочие поступления:
            <b>${money(r.income)}</b></p>

        <h2>Остаток: ${money(r.closing)}</h2>

        <div style="overflow:auto">
        <table>
            <tr>
                <th>Дата</th>
                <th>Операция</th>
                <th>Объект</th>
                <th>Описание</th>
                <th>Приход</th>
                <th>Расход</th>
            </tr>

            ${r.rows.map(o => `
                <tr>
                    <td>${esc(o.date)}</td>
                    <td>${kindName(o.kind)}</td>
                    <td>${esc(o.project || '')}</td>
                    <td>${esc(o.description || '')}</td>
                    <td>${o.amount > 0
                        ? money(o.amount) : '—'}</td>
                    <td>${o.amount < 0
                        ? money(-o.amount) : '—'}</td>
                </tr>
            `).join('')}
        </table>
        </div>`;

    } catch(e) {
        alert(e.message);
    }
};

window.walletExcel = function() {
    try {
        const r = reportInfo();
        const wb = XLSX.utils.book_new();

        addExcelSheet(wb,'Итоги',[
            ['Сотрудник',r.name],
            ['Период с',r.from],
            ['Период по',r.to],
            ['Начальный остаток',r.opening],
            ['Получено переводами',r.issued],
            ['Потрачено',r.spent],
            ['Отправлено переводами',r.returned],
            ['Прочие поступления',r.income],
            ['Конечный остаток',r.closing]
        ]);

        addExcelSheet(wb,'Операции',[
            ['Дата','Операция','Объект',
             'Описание','Приход','Расход'],

            ...r.rows.map(o => [
                o.date,
                kindName(o.kind),
                o.project || '',
                o.description || '',
                Math.max(0,o.amount),
                Math.max(0,-o.amount)
            ])
        ]);

        XLSX.writeFile(wb,
            'Подотчёт_'+r.name+'_'+r.from+'.xlsx'
        );

    } catch(e) {
        alert(e.message);
    }
};

const previousCash = renderCash;

renderCash = async function() {
    moveId = null;

    try {
        await previousCash();

        if (currentPage !== 'cash') return;

        await loadWallets();

        if (currentPage !== 'cash') return;

        const section = document.createElement('div');

        section.innerHTML =
            walletPanel() +
            moveForm() +
            moveHistory() +
            employeeForm();

        el('content').prepend(section);

    } catch(e) {
        alert(e.message);
    }
};

renderDashboard = function() {
    oldDashboard();

    const wrapper = document.createElement('div');
    wrapper.id = 'walletDashboard';

    wrapper.innerHTML =
        '<div class="panel">Загрузка касс...</div>';

    el('content').prepend(wrapper);

    loadWallets().then(() => {
        if (currentPage === 'dashboard' &&
            el('walletDashboard') === wrapper) {
            wrapper.innerHTML = walletPanel();
        }
    }).catch(e => {
        wrapper.textContent =
            'Ошибка касс: '+e.message;
    });
};

console.log('FG GROUP: wallets.js подключён');

})();
