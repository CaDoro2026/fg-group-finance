(function(){

function objectFinance(rows){

const expenses=rows.filter(o=>
o.operation_type==='expense');

const incomes=rows.filter(o=>
o.operation_type==='income'&&
o.project_id!=null);

const completed=expenses.filter(o=>
o.work_status==='completed');

const planned=expenses.filter(o=>
o.work_status==='planned');

const other=expenses.filter(o=>
o.work_status!=='completed'&&
o.work_status!=='planned');

const received=sum(incomes,'paid_amount');
const paid=sum(expenses,'paid_amount');
const cost=sum(expenses,'amount');
const clientTotal=sum(expenses,'client_amount');
const spentClient=sum(completed,'client_amount');
const waiting=sum(planned,'client_amount');

return {

received,
paid,
cost,
clientTotal,
spentClient,
waiting,

other:sum(other,'client_amount'),

clientBalance:round(received-spentClient),

cashBalance:round(received-paid),

clientDebt:round(clientTotal-received),

supplierDebt:round(cost-paid),

profit:round(clientTotal-cost),

missing:expenses.some(o=>o.client_amount==null)

};

}


function realCash(){

const clientReceived=sum(
operations.filter(o=>
o.operation_type==='income'&&
o.project_id!=null
),'paid_amount');

const fgReceived=sum(
operations.filter(o=>
o.operation_type==='income'&&
o.project_id==null
),'paid_amount');

const projectPaid=sum(
operations.filter(o=>
o.operation_type==='expense'&&
o.project_id!=null
),'paid_amount');

const officePaid=sum(
operations.filter(o=>
o.operation_type==='expense'&&
o.project_id==null
),'paid_amount');

return {

clientReceived,
fgReceived,
projectPaid,
officePaid,

balance:round(
clientReceived-projectPaid-officePaid
)

};

}


function cashPanel(){

const c=realCash();

return `

<div style="
background:#172b40;
color:white;
padding:25px;
border-radius:12px;
margin-bottom:20px;
">

<div style="
color:#d4b66c;
font-weight:bold;
letter-spacing:2px;
">

ГЛАВНАЯ КАССА

</div>

<div style="
font-size:40px;
font-weight:bold;
margin:15px 0;
">

${money(c.balance)}

</div>

<div style="
display:flex;
gap:35px;
flex-wrap:wrap;
">

<div>

Поступления от заказчиков

<h2 style="color:#80dfaa">
${money(c.clientReceived)}
</h2>

</div>

<div>

Фактически оплачено по объектам

<h2 style="color:#ff9999">
${money(c.projectPaid)}
</h2>

</div>

<div>

Оплачено офисных расходов

<h2 style="color:#ff9999">
${money(c.officePaid)}
</h2>

</div>

</div>

<div style="
font-size:13px;
opacity:0.8;
margin:15px 0;
">

Главная касса учитывает только
поступления от заказчиков
и фактические оплаты.

Прибыль и начальные остатки
в расчёт не включаются.

</div>

<button class="gold"
onclick="showPage('cash')">

Открыть кассу

</button>

</div>

<div class="cards">

${metric(
'Отдельные поступления FG',
c.fgReceived
)}

</div>

`;

}


function financeCards(f){

return `

<div class="cards">

${metric(
'Получено от заказчика',
f.received,'green'
)}

${metric(
'Потрачено по ценам заказчика',
f.spentClient
)}

${metric(
'Остаток заказчика',
f.clientBalance,
f.clientBalance<0?'red':'green'
)}

${metric(
'В ожидании',
f.waiting,'red'
)}

${metric(
'Без статуса / в процессе',
f.other
)}

${metric(
'Общая стоимость для заказчика',
f.clientTotal
)}

${metric(
'Наша себестоимость',
f.cost
)}

${metric(
'Фактически оплачено нами',
f.paid
)}

${metric(
'Остаток реальных денег',
f.cashBalance,
f.cashBalance<0?'red':'green'
)}

${metric(
'Остаток к получению от заказчика',
Math.max(0,f.clientDebt),'red'
)}

${metric(
'Остаток к оплате нами',
Math.max(0,f.supplierDebt),'red'
)}

${metric(
'Расчётная прибыль FG',
f.profit,
f.profit<0?'red':'green'
)}

</div>

${f.missing?`

<div class="notice">

У некоторых позиций не указана
цена заказчика.

Расчётные итоги и прибыль
могут быть неполными.

</div>

`:''}

`;

}


projectTable=function(){

return `

<div class="table-wrap">

<table>

<thead>

<tr>

<th>Объект</th>
<th>Получено от заказчика</th>
<th>Потрачено по ценам заказчика</th>
<th>Остаток заказчика</th>
<th>В ожидании</th>
<th>Без статуса / в процессе</th>
<th>Общая цена заказчику</th>
<th>Наша себестоимость</th>
<th>Оплачено нами</th>
<th>Остаток реальных денег</th>
<th>Заказчик должен нам</th>
<th>Мы должны оплатить</th>
<th>Прибыль FG</th>

</tr>

</thead>

<tbody>

${projects.map(p=>{

const f=objectFinance(
operations.filter(o=>
same(o.project_id,p.id))
);

return `

<tr>

<td>

<button class="light"
onclick="openProject(${Number(p.id)})">

${esc(p.name)}

</button>

</td>

<td class="green">
${money(f.received)}
</td>

<td>
${money(f.spentClient)}
</td>

<td class="${f.clientBalance<0?'red':'green'}">
${money(f.clientBalance)}
</td>

<td class="red">
${money(f.waiting)}
</td>

<td>
${money(f.other)}
</td>

<td>
${money(f.clientTotal)}
</td>

<td>
${money(f.cost)}
</td>

<td>
${money(f.paid)}
</td>

<td class="${f.cashBalance<0?'red':'green'}">
${money(f.cashBalance)}
</td>

<td class="red">
${money(Math.max(0,f.clientDebt))}
</td>

<td class="red">
${money(Math.max(0,f.supplierDebt))}
</td>

<td class="${f.profit<0?'red':'green'}">
${f.missing?'Не определена':money(f.profit)}
</td>

</tr>

`;

}).join('')}

</tbody>

</table>

</div>

`;

};


renderDashboard=function(){

const rows=operations.filter(o=>
o.project_id!=null);

const f=objectFinance(rows);

el('content').innerHTML=`

${cashPanel()}

<h3>Общая финансовая сводка</h3>

${financeCards(f)}

<div class="panel">

<h3>Финансовая сводка по объектам</h3>

${projectTable()}

</div>

`;

};


const oldProjectDetail=renderProjectDetail;

renderProjectDetail=function(){

oldProjectDetail.apply(this,arguments);

if(activeProject==null)return;

const f=objectFinance(
operations.filter(o=>
same(o.project_id,activeProject))
);

const cards=el('content')
.querySelector('.cards');

if(cards){

cards.outerHTML=financeCards(f);

}

};


renderCash=function(){

const c=realCash();

const rows=operations.filter(o=>

n(o.paid_amount)>0&&(

(
o.operation_type==='income'&&
o.project_id!=null
)

||

o.operation_type==='expense'

)

).sort((a,b)=>

String(b.operation_date).localeCompare(
String(a.operation_date)
)

);


el('content').innerHTML=`

${cashPanel()}

<div class="panel">

<h3>Движение денег главной кассы</h3>

<div class="table-wrap">

<table>

<thead>

<tr>

<th>Дата</th>
<th>Объект</th>
<th>Категория</th>
<th>Описание</th>
<th>Поступление</th>
<th>Списание</th>

</tr>

</thead>

<tbody>

${rows.map(o=>`

<tr>

<td>
${esc(o.operation_date)}
</td>

<td>

${o.project_id!=null
?esc(projectName(o.project_id))
:'Офисные расходы'}

</td>

<td>
${esc(categoryName(o.category_id))}
</td>

<td>
${esc(o.description)}
</td>

<td class="green">

${o.operation_type==='income'
?money(o.paid_amount):'—'}

</td>

<td class="red">

${o.operation_type==='expense'
?money(o.paid_amount):'—'}

</td>

</tr>

`).join('')}

</tbody>

<tfoot>

<tr>

<td colspan="4">
<b>ИТОГО</b>
</td>

<td class="green">

<b>
${money(c.clientReceived)}
</b>

</td>

<td class="red">

<b>
${money(c.projectPaid+c.officePaid)}
</b>

</td>

</tr>

<tr>

<td colspan="4">

<b>ОСТАТОК ГЛАВНОЙ КАССЫ</b>

</td>

<td colspan="2">

<b>
${money(c.balance)}
</b>

</td>

</tr>

</tfoot>

</table>

</div>

</div>

<div class="panel">

<h3>Отдельные поступления FG</h3>

<p>

Эти поступления не включаются
в главную кассу.

</p>

<div class="table-wrap">

<table>

<thead>

<tr>

<th>Дата</th>
<th>Описание</th>
<th>Сумма</th>

</tr>

</thead>

<tbody>

${operations.filter(o=>
o.operation_type==='income'&&
o.project_id==null&&
n(o.paid_amount)>0
).map(o=>`

<tr>

<td>
${esc(o.operation_date)}
</td>

<td>
${esc(o.description)}
</td>

<td class="green">
${money(o.paid_amount)}
</td>

</tr>

`).join('')}

</tbody>

<tfoot>

<tr>

<td colspan="2">
<b>Всего поступлений FG</b>
</td>

<td>
<b>${money(c.fgReceived)}</b>
</td>

</tr>

</tfoot>

</table>

</div>

</div>

`;

};


if(
currentPage==='dashboard'||
currentPage==='cash'
){

renderPage();

}

})();
