(function () {

'use strict';

let fgRows = [];
let fgDocs = [];
let fgEditing = null;
let fgBusy = false;

const fgBucket = 'fg-office-receipts';

const fgCategories = [
    'Пополнение кассы',
    'Заработная плата',
    'Аванс сотруднику',
    'Аренда офиса',
    'Коммунальные расходы',
    'Канцелярия',
    'Транспорт',
    'Связь и интернет',
    'Налоги',
    'Банковские комиссии',
    'Хозяйственные расходы',
    'Прочие расходы',
    'Перевод между кассами'
];

const fgOldDashboard = renderDashboard;

function fgProjectIncome() {
    return round(
        operations
        .filter(o =>
            o.operation_type === 'income' &&
            o.project_id != null
        )
        .reduce((s,o) => s+n(o.paid_amount),0)
    );
}

function fgBalances(rows = fgRows) {

    let cash = 0;
    let bank = 0;
    let income = 0;
    let expense = 0;

    rows.forEach(o => {

        const a = n(o.amount);
        let change = 0;

        if(o.operation_type === 'income'){
            change = a;
            income += a;
        }

        if(o.operation_type === 'expense'){
            change = -a;
            expense += a;
        }

        if(o.operation_type === 'transfer'){
            change = -a;

            if(o.target_method === 'cash'){
                cash += a;
            }else{
                bank += a;
            }
        }

        if(o.payment_method === 'cash'){
            cash += change;
        }else{
            bank += change;
        }

    });

    return {
        cash:round(cash),
        bank:round(bank),
        total:round(cash+bank),
        income:round(income),
        expense:round(expense)
    };
}

async function fgReadTable(table){

    let rows = [];
    let start = 0;

    while(true){

        const {data,error} = await db
        .from(table)
        .select('*')
        .order('id')
        .range(start,start+499);

        if(error) throw error;

        rows.push(...(data||[]));

        if(!data || data.length<500) break;

        start += 500;
    }

    return rows;
}

async function fgLoad(){

    const result = await Promise.all([
        fgReadTable('fg_cash_operations'),
        fgReadTable('fg_cash_documents')
    ]);

    fgRows = result[0];
    fgDocs = result[1];

    fgRows.sort((a,b)=>
        String(b.operation_date)
        .localeCompare(String(a.operation_date))
        || Number(b.id)-Number(a.id)
    );
}

function fgMethod(v){
    return v==='cash'?'Наличные':'Банк';
}

function fgType(v){

    if(v==='income') return 'Пополнение';
    if(v==='expense') return 'Расход';

    return 'Перевод';
}

function fgIncomePanel(){

    return `
    <div class="panel" style="
        background:#172b40;
        color:white;
        padding:24px;
        border:1px solid #c5a15b;
        margin-bottom:18px;
    ">

        <div style="
            color:#dfbf7c;
            font-weight:bold;
            letter-spacing:1px;
        ">
            ВСЕ ПОСТУПЛЕНИЯ ПО ОБЪЕКТАМ
        </div>

        <div style="
            font-size:38px;
            font-weight:bold;
            margin-top:12px;
        ">
            ${money(fgProjectIncome())}
        </div>

        <div style="opacity:.7;margin-top:8px">
            Информационная сумма поступлений
            от всех заказчиков
        </div>

    </div>`;
}

function fgCashPanel(){

    const b = fgBalances();

    return `
    <div class="panel" style="
        background:#172b40;
        color:white;
        padding:24px;
        border:1px solid #c5a15b;
        margin-bottom:18px;
    ">

        <div style="
            color:#dfbf7c;
            font-weight:bold;
            letter-spacing:1px;
        ">
            ГЛАВНАЯ КАССА FG GROUP
        </div>

        <div style="
            font-size:38px;
            font-weight:bold;
            margin:15px 0;
        ">
            ${money(b.total)}
        </div>

        <div style="
            display:grid;
            grid-template-columns:
                repeat(auto-fit,minmax(160px,1fr));
            gap:15px;
        ">

            <div>
                <small>НАЛИЧНЫЕ</small>
                <h2 style="color:white">
                    ${money(b.cash)}
                </h2>
            </div>

            <div>
                <small>БАНК</small>
                <h2 style="color:white">
                    ${money(b.bank)}
                </h2>
            </div>

            <div>
                <small>ПОПОЛНЕНИЯ</small>
                <h2 style="color:#86efac">
                    ${money(b.income)}
                </h2>
            </div>

            <div>
                <small>РАСХОДЫ</small>
                <h2 style="color:#fca5a5">
                    ${money(b.expense)}
                </h2>
            </div>

        </div>

        <div style="
            display:flex;
            gap:10px;
            flex-wrap:wrap;
            margin-top:20px;
        ">

            <button onclick="fgOpen('income')">
                + Пополнить кассу
            </button>

            <button onclick="fgOpen('expense')">
                − Списать расход
            </button>

            <button onclick="fgOpen('transfer')">
                Перевод
            </button>

            <button onclick="showPage('cash')">
                История кассы
            </button>

        </div>

    </div>`;
}

function fgForm(){

    return `
    <div class="panel" id="fgCashForm">

        <h3 id="fgFormTitle">
            Новая операция FG GROUP
        </h3>

        <div style="
            display:grid;
            grid-template-columns:
                repeat(auto-fit,minmax(210px,1fr));
            gap:15px;
        ">

            <div>
                <label>Дата</label>
                <input type="date"
                    id="fgDate"
                    value="${today()}">
            </div>

            <div>
                <label>Тип операции</label>
                <select id="fgType"
                    onchange="fgTypeChange()">

                    <option value="income">
                        Пополнение
                    </option>

                    <option value="expense">
                        Расход
                    </option>

                    <option value="transfer">
                        Перевод
                    </option>

                </select>
            </div>

            <div>
                <label>Касса / способ оплаты</label>

                <select id="fgMethod"
                    onchange="fgTypeChange()">

                    <option value="cash">
                        Наличные
                    </option>

                    <option value="bank">
                        Банк
                    </option>

                </select>
            </div>

            <div id="fgTargetWrap"
                style="display:none">

                <label>Куда перевести</label>

                <select id="fgTarget">
                    <option value="cash">
                        Наличные
                    </option>
                    <option value="bank">
                        Банк
                    </option>
                </select>
            </div>

            <div>
                <label>Категория</label>

                <select id="fgCategory">

                    ${fgCategories.map(c=>
                        `<option value="${esc(c)}">
                            ${esc(c)}
                        </option>`
                    ).join('')}

                </select>
            </div>

            <div>
                <label>Сотрудник / получатель</label>
                <input id="fgEmployee"
                    placeholder="Имя и фамилия">
            </div>

            <div>
                <label>Сумма AZN</label>
                <input id="fgAmount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00">
            </div>

            <div>
                <label>Номер документа</label>
                <input id="fgDocNumber">
            </div>

        </div>

        <div style="margin-top:15px">

            <label>Описание операции</label>

            <textarea id="fgDescription"
                placeholder="Назначение платежа"
                style="width:100%">
            </textarea>

        </div>

        <div style="margin-top:15px">

            <label>Чеки / накладные / документы</label>

            <input id="fgFiles"
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.pdf">

        </div>

        <div style="
            display:flex;
            gap:10px;
            margin-top:20px;
        ">

            <button id="fgSaveButton"
                onclick="fgSave()">
                Сохранить операцию
            </button>

            <button onclick="fgReset()">
                Отмена / Очистить
            </button>

        </div>

    </div>`;
}

window.fgTypeChange = function(){

    const type = val('fgType');

    el('fgTargetWrap').style.display =
        type==='transfer'?'block':'none';

    if(type==='transfer'){

        el('fgTarget').value =
            val('fgMethod')==='cash'
            ?'bank':'cash';

        el('fgCategory').value =
            'Перевод между кассами';

    }

    if(type==='income'){
        el('fgCategory').value =
            'Пополнение кассы';
    }

    if(type==='expense'){
        el('fgCategory').value =
            'Заработная плата';
    }

};

window.fgReset = function(){

    fgEditing = null;

    const form = el('fgCashForm');

    if(form){

        form.outerHTML = fgForm();

        fgTypeChange();
    }
};

window.fgOpen = async function(type){

    if(currentPage!=='cash'){
        showPage('cash');
    }

    try{

        await fgLoad();

        if(currentPage!=='cash') return;

        fgRenderCash();

        el('fgType').value = type;

        fgTypeChange();

        el('fgCashForm').scrollIntoView({
            behavior:'smooth'
        });

    }catch(e){

        notify(e.message,'error');

    }
};

async function fgUpload(operationId,files){

    for(const file of files){

        const path =
            'operations/'+operationId+'/'
            +crypto.randomUUID()+'-'
            +file.name.replace(
                /[^a-zA-Z0-9._-]/g,'_'
            );

        const uploaded = await db.storage
            .from(fgBucket)
            .upload(path,file,{
                contentType:file.type,
                upsert:false
            });

        if(uploaded.error){
            throw uploaded.error;
        }

        const saved = await db
            .from('fg_cash_documents')
            .insert({
                operation_id:operationId,
                file_name:file.name,
                file_path:path,
                file_type:file.type,
                file_size:file.size
            });

        if(saved.error){

            await db.storage
                .from(fgBucket)
                .remove([path]);

            throw saved.error;
        }
    }
}

window.fgSave = async function(){

    if(fgBusy) return;

    const type = val('fgType');
    const amount = Number(val('fgAmount'));

    if(!val('fgDate')){
        alert('Укажите дату');
        return;
    }

    if(!Number.isFinite(amount)||amount<=0){
        alert('Укажите правильную сумму');
        return;
    }

    const payload = {

        operation_date:val('fgDate'),

        operation_type:type,

        payment_method:val('fgMethod'),

        target_method:
            type==='transfer'
            ?val('fgTarget'):null,

        category:
            type==='transfer'
            ?'Перевод между кассами'
            :val('fgCategory'),

        description:val('fgDescription'),

        employee_name:val('fgEmployee'),

        amount:round(amount),

        document_number:val('fgDocNumber')
    };

    if(type==='transfer' &&
        payload.payment_method===
        payload.target_method){

        alert('Выберите разные кассы');
        return;
    }

    if(payload.category==='Заработная плата'
        && type==='expense'
        && !payload.employee_name){

        alert('Укажите сотрудника');
        return;
    }

    const files = Array.from(
        el('fgFiles').files||[]
    );

    for(const file of files){

        if(file.size>20*1024*1024){

            alert(
                'Файл больше 20 МБ: '+file.name
            );

            return;
        }

        if(![
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/pdf'
        ].includes(file.type)){

            alert(
                'Недопустимый формат: '+file.name
            );

            return;
        }
    }

    fgBusy = true;

    const button = el('fgSaveButton');

    if(button) button.disabled = true;

    let savedId = null;

    try{

        await fgLoad();

        const testRows = fgRows.filter(o=>
            !same(o.id,fgEditing)
        );

        testRows.push(payload);

        const b = fgBalances(testRows);

        if(b.cash<0 || b.bank<0){

            alert(
                'Недостаточно денег в выбранной кассе'
            );

            return;
        }

        let query;

        if(fgEditing!==null){

            query = db
                .from('fg_cash_operations')
                .update(payload)
                .eq('id',fgEditing);

        }else{

            query = db
                .from('fg_cash_operations')
                .insert(payload);

        }

        const {data,error} = await query
            .select('id')
            .single();

        if(error) throw error;

        savedId = data.id;

        fgEditing = savedId;

        await fgUpload(savedId,files);

        fgEditing = null;

        await fgLoad();

        if(currentPage==='cash'){
            fgRenderCash();
        }

        notify('Операция сохранена');

    }catch(e){

        if(savedId!==null){

            alert(
                'Денежная операция сохранена, '+
                'но возникла ошибка документов: '+
                e.message+
                '. Не создавайте повторную операцию.'
            );

            fgEditing = savedId;

            if(el('fgFormTitle')){
                el('fgFormTitle').textContent =
                    'Операция сохранена — документы';
            }

        }else{

            notify(e.message,'error');

        }

    }finally{

        fgBusy = false;

        if(el('fgSaveButton')){
            el('fgSaveButton').disabled = false;
        }
    }
};

function fgFiltered(){

    const from = val('fgFrom');
    const to = val('fgTo');
    const type = val('fgFilterType');
    const method = val('fgFilterMethod');
    const category = val('fgFilterCategory');

    return fgRows.filter(o=>{

        if(from && o.operation_date<from)
            return false;

        if(to && o.operation_date>to)
            return false;

        if(type && o.operation_type!==type)
            return false;

        if(method &&
            o.payment_method!==method &&
            o.target_method!==method)
            return false;

        if(category && o.category!==category)
            return false;

        return true;
    });
}

function fgDocumentButtons(id){

    const docs = fgDocs.filter(d=>
        same(d.operation_id,id)
    );

    if(!docs.length) return '—';

    return docs.map(d=>`
        <button onclick="fgViewDoc(${Number(d.id)})">
            ${esc(d.file_name)}
        </button>
    `).join(' ');
}

window.fgViewDoc = async function(id){

    const d = fgDocs.find(o=>same(o.id,id));

    if(!d) return;

    const w = window.open('','_blank');

    if(w) w.opener = null;

    const {data,error} = await db.storage
        .from(fgBucket)
        .createSignedUrl(d.file_path,300);

    if(error){

        if(w) w.close();

        alert(error.message);

        return;
    }

    if(w){

        w.location.href = data.signedUrl;

    }else{

        window.location.href = data.signedUrl;

    }
};

window.fgEdit = function(id){

    const o = fgRows.find(r=>same(r.id,id));

    if(!o) return;

    fgReset();

    fgEditing = o.id;

    el('fgFormTitle').textContent =
        'Редактирование операции';

    el('fgDate').value = o.operation_date;

    el('fgType').value = o.operation_type;

    el('fgMethod').value = o.payment_method;

    fgTypeChange();

    if(o.target_method){
        el('fgTarget').value = o.target_method;
    }

    el('fgCategory').value = o.category;

    el('fgEmployee').value =
        o.employee_name||'';

    el('fgAmount').value = o.amount;

    el('fgDocNumber').value =
        o.document_number||'';

    el('fgDescription').value =
        o.description||'';

    el('fgCashForm').scrollIntoView({
        behavior:'smooth'
    });
};

window.fgDelete = async function(id){

    if(fgBusy) return;

    if(!confirm('Удалить операцию кассы?'))
        return;

    fgBusy = true;

    try{

        await fgLoad();

        const remaining = fgRows.filter(o=>
            !same(o.id,id)
        );

        const b = fgBalances(remaining);

        if(b.cash<0 || b.bank<0){

            alert(
                'Удаление создаст отрицательный остаток'
            );

            return;
        }

        const paths = fgDocs
            .filter(d=>same(d.operation_id,id))
            .map(d=>d.file_path);

        const {error} = await db
            .from('fg_cash_operations')
            .delete()
            .eq('id',id);

        if(error) throw error;

        if(paths.length){

            const result = await db.storage
                .from(fgBucket)
                .remove(paths);

            if(result.error){

                alert(
                    'Операция удалена, но не удалось '+
                    'удалить файлы из хранилища.'
                );
            }
        }

        fgEditing = null;

        await fgLoad();

        if(currentPage==='cash'){
            fgRenderCash();
        }

    }catch(e){

        notify(e.message,'error');

    }finally{

        fgBusy = false;
    }
};

function fgFilters(){

    return `
    <div class="panel">

        <h3>История движения денег FG GROUP</h3>

        <div style="
            display:grid;
            grid-template-columns:
                repeat(auto-fit,minmax(150px,1fr));
            gap:12px;
        ">

            <div>
                <label>Дата с</label>
                <input type="date" id="fgFrom"
                    onchange="fgRenderTable()">
            </div>

            <div>
                <label>Дата по</label>
                <input type="date" id="fgTo"
                    onchange="fgRenderTable()">
            </div>

            <div>
                <label>Тип операции</label>

                <select id="fgFilterType"
                    onchange="fgRenderTable()">

                    <option value="">Все</option>

                    <option value="income">
                        Пополнения
                    </option>

                    <option value="expense">
                        Расходы
                    </option>

                    <option value="transfer">
                        Переводы
                    </option>

                </select>
            </div>

            <div>
                <label>Способ оплаты</label>

                <select id="fgFilterMethod"
                    onchange="fgRenderTable()">

                    <option value="">Все</option>

                    <option value="cash">
                        Наличные
                    </option>

                    <option value="bank">
                        Банк
                    </option>

                </select>
            </div>

            <div>
                <label>Категория</label>

                <select id="fgFilterCategory"
                    onchange="fgRenderTable()">

                    <option value="">Все</option>

                    ${fgCategories.map(c=>`
                        <option value="${esc(c)}">
                            ${esc(c)}
                        </option>
                    `).join('')}

                </select>
            </div>

        </div>

        <div style="
            display:flex;
            gap:10px;
            margin:15px 0;
        ">

            <button onclick="fgExcel()">
                Скачать Excel
            </button>

            <button onclick="fgPrint()">
                Печать отчёта
            </button>

        </div>

        <div id="fgHistory"></div>

    </div>`;
}

window.fgRenderTable = function(){

    if(!el('fgHistory')) return;

    const rows = fgFiltered();
    const b = fgBalances(rows);

    el('fgHistory').innerHTML = `

    <div style="
        display:flex;
        flex-wrap:wrap;
        gap:25px;
        margin:15px 0;
    ">

        <strong style="color:green">
            Поступления: ${money(b.income)}
        </strong>

        <strong style="color:#b91c1c">
            Расходы: ${money(b.expense)}
        </strong>

    </div>

    <div style="overflow:auto">

    <table>

        <thead>

            <tr>
                <th>Дата</th>
                <th>Операция</th>
                <th>Категория</th>
                <th>Сотрудник</th>
                <th>Описание</th>
                <th>Касса</th>
                <th>Приход</th>
                <th>Расход</th>
                <th>Перевод</th>
                <th>№ документа</th>
                <th>Чеки</th>
                <th>Действия</th>
            </tr>

        </thead>

        <tbody>

            ${rows.map(o=>`

            <tr>

                <td>${esc(o.operation_date)}</td>

                <td>
                    ${fgType(o.operation_type)}
                </td>

                <td>${esc(o.category)}</td>

                <td>${esc(o.employee_name||'')}</td>

                <td>${esc(o.description||'')}</td>

                <td>
                    ${fgMethod(o.payment_method)}
                    ${o.target_method
                        ?' → '+fgMethod(o.target_method)
                        :''}
                </td>

                <td style="color:green">
                    ${o.operation_type==='income'
                        ?money(o.amount):'—'}
                </td>

                <td style="color:#b91c1c">
                    ${o.operation_type==='expense'
                        ?money(o.amount):'—'}
                </td>

                <td>
                    ${o.operation_type==='transfer'
                        ?money(o.amount):'—'}
                </td>

                <td>
                    ${esc(o.document_number||'')}
                </td>

                <td>
                    ${fgDocumentButtons(o.id)}
                </td>

                <td>

                    <button
                        onclick="fgEdit(${Number(o.id)})">
                        Изменить
                    </button>

                    <button
                        onclick="fgDelete(${Number(o.id)})">
                        Удалить
                    </button>

                </td>

            </tr>

            `).join('')}

            ${!rows.length?`
                <tr>
                    <td colspan="12">
                        Нет операций
                    </td>
                </tr>
            `:''}

        </tbody>

    </table>

    </div>`;
};

function fgReportData(rows){

    return [

        [
            'Дата',
            'Операция',
            'Категория',
            'Сотрудник',
            'Описание',
            'Касса',
            'Приход',
            'Расход',
            'Перевод',
            'Номер документа'
        ],

        ...rows.map(o=>[

            o.operation_date,

            fgType(o.operation_type),

            o.category,

            o.employee_name||'',

            o.description||'',

            fgMethod(o.payment_method)+
            (o.target_method
                ?' → '+fgMethod(o.target_method)
                :''),

            o.operation_type==='income'
                ?n(o.amount):0,

            o.operation_type==='expense'
                ?n(o.amount):0,

            o.operation_type==='transfer'
                ?n(o.amount):0,

            o.document_number||''

        ])
    ];
}

window.fgExcel = function(){

    if(typeof XLSX==='undefined'){

        alert('Excel не загрузился');
        return;
    }

    const rows = fgFiltered();

    const b = fgBalances(rows);
    const full = fgBalances();

    const wb = XLSX.utils.book_new();

    addExcelSheet(wb,'Сводный отчёт',[

        ['FG GROUP — рабочая касса'],

        ['Дата с',val('fgFrom')||'Все даты'],

        ['Дата по',val('fgTo')||'Все даты'],

        ['Поступления по фильтру',b.income],

        ['Расходы по фильтру',b.expense],

        ['Текущий остаток наличных',full.cash],

        ['Текущий остаток банка',full.bank],

        ['Текущий общий остаток',full.total]

    ]);

    addExcelSheet(
        wb,
        'Все операции',
        fgReportData(rows)
    );

    addExcelSheet(
        wb,
        'Заработная плата',
        fgReportData(rows.filter(o=>
            o.category==='Заработная плата'
        ))
    );

    addExcelSheet(
        wb,
        'Офисные расходы',
        fgReportData(rows.filter(o=>
            o.operation_type==='expense' &&
            o.category!=='Заработная плата'
        ))
    );

    addExcelSheet(
        wb,
        'Наличные',
        fgReportData(rows.filter(o=>
            o.payment_method==='cash' ||
            o.target_method==='cash'
        ))
    );

    addExcelSheet(
        wb,
        'Банк',
        fgReportData(rows.filter(o=>
            o.payment_method==='bank' ||
            o.target_method==='bank'
        ))
    );

    XLSX.writeFile(
        wb,
        'FG_GROUP_Касса_'+today()+'.xlsx'
    );
};

window.fgPrint = function(){

    const rows = fgFiltered();
    const b = fgBalances(rows);
    const full = fgBalances();

    const data = fgReportData(rows);

    const w = window.open('','_blank');

    if(!w){

        alert('Разрешите всплывающие окна');

        return;
    }

    w.opener = null;

    w.document.write(`

    <!DOCTYPE html>

    <html lang="ru">

    <head>

        <meta charset="UTF-8">

        <title>FG GROUP — Отчёт кассы</title>

        <style>

            body{
                font-family:Arial,sans-serif;
                padding:25px;
                color:#172b40;
            }

            h1{
                border-bottom:3px solid #c5a15b;
                padding-bottom:12px;
            }

            table{
                width:100%;
                border-collapse:collapse;
                font-size:11px;
            }

            th,td{
                border:1px solid #ccc;
                padding:7px;
                text-align:left;
            }

            th{
                background:#172b40;
                color:white;
            }

            @page{
                size:A4 landscape;
                margin:12mm;
            }

            @media print{
                button{display:none}
            }

        </style>

    </head>

    <body>

        <button onclick="window.print()">
            Печать
        </button>

        <h1>FG GROUP</h1>

        <h2>Отчёт рабочей кассы</h2>

        <p>
            Период:
            ${esc(val('fgFrom')||'Все даты')}
            —
            ${esc(val('fgTo')||'Все даты')}
        </p>

        <p>
            Поступления по фильтру:
            <b>${money(b.income)}</b>
        </p>

        <p>
            Расходы по фильтру:
            <b>${money(b.expense)}</b>
        </p>

        <p>
            Текущий остаток наличных:
            <b>${money(full.cash)}</b>
        </p>

        <p>
            Текущий остаток банка:
            <b>${money(full.bank)}</b>
        </p>

        <p>
            Текущий общий остаток:
            <b>${money(full.total)}</b>
        </p>

        <table>

            <thead>

                <tr>

                    ${data[0].map(c=>
                        '<th>'+esc(c)+'</th>'
                    ).join('')}

                </tr>

            </thead>

            <tbody>

                ${data.slice(1).map(r=>`

                    <tr>

                        ${r.map((c,i)=>
                            '<td>'+
                            esc(
                                i>=6&&i<=8
                                ?money(c):String(c)
                            )+
                            '</td>'
                        ).join('')}

                    </tr>

                `).join('')}

            </tbody>

        </table>

        <p style="margin-top:40px">
            Ответственное лицо:
            ____________________
        </p>

    </body>

    </html>

    `);

    w.document.close();
};

function fgRenderCash(){

    el('content').innerHTML =

        fgIncomePanel() +

        fgCashPanel() +

        fgForm() +

        fgFilters();

    fgTypeChange();

    fgRenderTable();
}

renderCash = async function(){

    el('content').innerHTML =
        fgIncomePanel()+
        '<div class="panel">Загрузка кассы...</div>';

    try{

        await fgLoad();

        if(currentPage==='cash'){
            fgRenderCash();
        }

    }catch(e){

        if(currentPage==='cash'){

            el('content').innerHTML =
                fgIncomePanel()+
                '<div class="panel">'+
                'Ошибка загрузки кассы: '+
                esc(e.message)+
                '</div>';
        }
    }
};

renderDashboard = function(){

    fgOldDashboard();

    const content = el('content');

    const oldCash = content.firstElementChild;

    if(oldCash &&
        oldCash.textContent.includes('ГЛАВНАЯ КАССА')){

        oldCash.remove();

    }

    const wrapper = document.createElement('div');

    wrapper.id = 'fgNewDashboardCash';

    wrapper.innerHTML =
        fgIncomePanel()+
        '<div class="panel">Загрузка кассы FG...</div>';

    content.prepend(wrapper);

    fgLoad().then(()=>{

        if(currentPage==='dashboard' &&
            el('fgNewDashboardCash')===wrapper){

            wrapper.innerHTML =
                fgIncomePanel()+fgCashPanel();
        }

    }).catch(e=>{

        if(el('fgNewDashboardCash')===wrapper){

            wrapper.innerHTML =
                fgIncomePanel()+
                '<div class="panel">'+
                'Ошибка загрузки FG: '+
                esc(e.message)+
                '</div>';
        }
    });
};

if(document.getElementById('app') &&
    operations.length){

    if(currentPage==='dashboard' ||
        currentPage==='cash'){

        renderPage();
    }
}

console.log('FG GROUP: новая касса подключена');

})();
