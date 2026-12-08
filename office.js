(function(){

const oldRenderPage=renderPage;
const oldSaveOperation=saveOperation;
const oldReportRows=reportRows;
const oldEditOperation=editOperation;

let officeFrom='';
let officeTo='';
let officeCategory='';
let officeSearch='';

pageNames.office='Офисные расходы';

const nav=document.querySelector('.nav');

const officeButton=document.createElement('button');

officeButton.dataset.page='office';

officeButton.textContent='Офисные расходы';

officeButton.onclick=()=>{
showPage('office');
};

const cashButton=nav.querySelector(
'[data-page="cash"]'
);

nav.insertBefore(officeButton,cashButton);

function officeRows(){

return operations.filter(o=>

o.operation_type==='expense'&&
o.project_id==null

);

}

function filteredOfficeRows(){

return officeRows().filter(o=>{

if(officeFrom&&
o.operation_date<officeFrom)return false;

if(officeTo&&
o.operation_date>officeTo)return false;

if(officeCategory&&
!same(o.category_id,officeCategory))
return false;

const text=[
o.description,
o.partner_name,
categoryName(o.category_id),
o.document_number
].join(' ').toLowerCase();

return text.includes(
officeSearch.toLowerCase()
);

}).sort((a,b)=>

String(b.operation_date).localeCompare(
String(a.operation_date)
)

);

}

window.renderOffice=function(){

el('content').innerHTML=`

<div class="notice">

Офисные расходы списываются
из главной общей кассы.

В отчёты заказчиков они не включаются.

</div>

<div id="officeSummary"></div>

<div class="panel">

<h3>Добавить офисный расход</h3>

${operationForm(false)}

</div>

<div class="panel">

<h3>Фильтры офисных расходов</h3>

<div class="formgrid">

<div>
<label>Дата от</label>
<input type="date"
id="officeFrom"
value="${esc(officeFrom)}"
onchange="officeFilter()">
</div>

<div>
<label>Дата до</label>
<input type="date"
id="officeTo"
value="${esc(officeTo)}"
onchange="officeFilter()">
</div>

<div>

<label>Категория</label>

<select id="officeCategory"
onchange="officeFilter()">

<option value="">Все категории</option>

${categories.filter(c=>
!c.type||c.type==='expense'
).map(c=>`

<option value="${esc(c.id)}"
${same(c.id,officeCategory)
?'selected':''}>

${esc(c.name)}

</option>

`).join('')}

</select>

</div>

<div>

<label>Поиск</label>

<input id="officeSearch"
value="${esc(officeSearch)}"
placeholder="Название, сотрудник, поставщик"
oninput="officeFilter()">

</div>

</div>

<div class="actions">

<button class="light"
onclick="resetOfficeFilters()">

Сбросить фильтры

</button>

<button class="gold"
onclick="exportOffice()">

Скачать Excel

</button>

<button class="light"
onclick="printOffice()">

Распечатать отчёт

</button>

</div>

</div>

<div class="panel">

<h3>Расходы по категориям</h3>

<div id="officeCategories"></div>

</div>

<div class="panel">

<h3>Все офисные расходы</h3>

<div id="officeTable"></div>

</div>

`;

el('opType').value='expense';

operationType();

el('opType').disabled=true;

el('opProject').value='';

el('opProject').disabled=true;

el('opProject').parentElement
.classList.add('hidden');

[
'clientUnitField',
'clientAmountField',
'fgClientStatusField'
].forEach(id=>{

el(id)?.classList.add('hidden');

});

el('opClient').value='';

el('opClientUnit').value='';

el('saveOperationButton').textContent=
'Сохранить офисный расход';

renderOfficeTable();

};

const oldCalculateOperation=
calculateOperation;

calculateOperation=function(){

if(currentPage!=='office'){

return oldCalculateOperation
.apply(this,arguments);

}

const amount=n(val('opAmount'));

const paid=n(val('opPaid'));

const target=el('opCalculation');

if(!target)return;

target.innerHTML=`

<div class="notice">

Общая сумма расхода:

<b>${money(amount)}</b>

<br>

Списание из главной кассы:

<b>${money(paid)}</b>

<br>

Осталось оплатить:

<b class="red">

${money(Math.max(0,amount-paid))}

</b>

</div>

`;

};

saveOperation=async function(btn){

if(currentPage==='office'){

el('opType').value='expense';

el('opProject').value='';

el('opClient').value='';

el('opClientUnit').value='';

}

return oldSaveOperation.call(this,btn);

};

editOperation=function(id){

if(currentPage==='office'){

const o=officeRows().find(x=>
same(x.id,id));

if(!o)return;

}

oldEditOperation.apply(this,arguments);

if(currentPage==='office'){

el('opProject').value='';

el('opProject').disabled=true;

[
'clientUnitField',
'clientAmountField',
'fgClientStatusField'
].forEach(id=>{

el(id)?.classList.add('hidden');

});

calculateOperation();

}

};

renderPage=function(){

if(currentPage==='office'){

el('pageTitle').textContent=
'Офисные расходы';

renderOffice();

if(loadErrors.length){

notify(
'Данные загружены не полностью: '+
loadErrors.join('; '),
'error'
);

}

return;

}

return oldRenderPage.apply(this,arguments);

};

window.officeFilter=function(){

officeFrom=val('officeFrom');

officeTo=val('officeTo');

officeCategory=val('officeCategory');

officeSearch=val('officeSearch');

renderOfficeTable();

};

window.resetOfficeFilters=function(){

officeFrom='';
officeTo='';
officeCategory='';
officeSearch='';

el('officeFrom').value='';
el('officeTo').value='';
el('officeCategory').value='';
el('officeSearch').value='';

renderOfficeTable();

};

function officeCategoryTotals(rows){

const names=[...new Set(

rows.map(o=>
categoryName(o.category_id))

)];

return names.map(name=>{

const list=rows.filter(o=>

categoryName(o.category_id)===name

);

const amount=sum(list,'amount');

const paid=sum(list,'paid_amount');

return {

name,
amount,
paid,
debt:round(amount-paid)

};

});

}

window.renderOfficeTable=function(){

const rows=filteredOfficeRows();

const total=sum(rows,'amount');

const paid=sum(rows,'paid_amount');

const planned=sum(rows.filter(o=>

o.work_status==='planned'

),'amount');

el('officeSummary').innerHTML=`

<div class="cards">

${metric('Общие офисные расходы',total)}

${metric('Фактически оплачено',paid,'green')}

${metric('Задолженность',total-paid,'red')}

${metric('Запланировано',planned,'red')}

</div>

`;

const categoryTotals=officeCategoryTotals(rows);

el('officeCategories').innerHTML=`

<div class="table-wrap">

<table>

<thead>

<tr>
<th>Категория</th>
<th>Общая сумма</th>
<th>Оплачено</th>
<th>Задолженность</th>
</tr>

</thead>

<tbody>

${categoryTotals.map(c=>`

<tr>

<td>${esc(c.name)}</td>

<td>${money(c.amount)}</td>

<td class="green">${money(c.paid)}</td>

<td class="red">${money(c.debt)}</td>

</tr>

`).join('')}

</tbody>

</table>

</div>

`;

el('officeTable').innerHTML=`

<div class="table-wrap">

<table>

<thead>

<tr>

<th>Дата</th>

<th>Категория</th>

<th>Описание</th>

<th>Поставщик / сотрудник</th>

<th>Количество</th>

<th>Ед. изм.</th>

<th>Сумма</th>

<th>Оплачено</th>

<th>Задолженность</th>

<th>Статус</th>

<th>Номер документа</th>

<th>Документы</th>

<th>Действия</th>

</tr>

</thead>

<tbody>

${rows.map(o=>`

<tr class="${executionClass(o)}">

<td>${esc(o.operation_date)}</td>

<td>${esc(categoryName(o.category_id))}</td>

<td>${esc(o.description)}</td>

<td>${esc(o.partner_name)}</td>

<td>${esc(o.quantity??'')}</td>

<td>${esc(o.unit||'')}</td>

<td>${money(o.amount)}</td>

<td>${money(o.paid_amount)}</td>

<td class="red">

${money(n(o.amount)-n(o.paid_amount))}

</td>

<td>${esc(executionStatus(o))}</td>

<td>${esc(o.document_number||'')}</td>

<td>${documentButtons(o.id)}</td>

<td>

<button class="light"
onclick="editOperation(${Number(o.id)})">

Изменить

</button>

<button class="danger"
onclick="deleteOperation(${Number(o.id)})">

Удалить

</button>

</td>

</tr>

`).join('')||

'<tr><td colspan="13">Нет расходов</td></tr>'}

</tbody>

<tfoot>

<tr>

<td colspan="6"><b>ИТОГО</b></td>

<td><b>${money(total)}</b></td>

<td><b>${money(paid)}</b></td>

<td><b>${money(total-paid)}</b></td>

<td colspan="4"></td>

</tr>

</tfoot>

</table>

</div>

`;

};

function officeReportData(rows){

return [

[
'Дата',
'Категория',
'Описание',
'Поставщик / сотрудник',
'Количество',
'Ед. изм.',
'Цена за единицу',
'Сумма',
'Оплачено',
'Задолженность',
'Статус',
'Номер документа'
],

...rows.map(o=>[

o.operation_date,

categoryName(o.category_id),

o.description,

o.partner_name,

o.quantity??'',

o.unit||'',

o.unit_cost??'',

n(o.amount),

n(o.paid_amount),

round(n(o.amount)-n(o.paid_amount)),

executionStatus(o),

o.document_number||''

])

];

}

window.exportOffice=function(){

if(loadErrors.length){

notify('Данные загружены не полностью','error');

return;

}

if(typeof XLSX==='undefined'){

notify('Excel не загрузился','error');

return;

}

const rows=filteredOfficeRows();

const total=sum(rows,'amount');

const paid=sum(rows,'paid_amount');

const wb=XLSX.utils.book_new();

addExcelSheet(wb,'Финансовые итоги',[

['FG GROUP','Офисные расходы'],

['Период от',officeFrom||'Все даты'],

['Период до',officeTo||'Все даты'],

['Общая сумма',total],

['Оплачено',paid],

['Задолженность',round(total-paid)]

]);

addExcelSheet(

wb,'Все офисные расходы',

officeReportData(rows)

);

addExcelSheet(wb,'По категориям',[

['Категория','Сумма','Оплачено','Долг'],

...officeCategoryTotals(rows).map(c=>[

c.name,c.amount,c.paid,c.debt

])

]);

XLSX.writeFile(

wb,'Офисные_расходы_'+today()+'.xlsx'

);

};

window.printOffice=function(){

if(loadErrors.length){

notify('Данные загружены не полностью','error');

return;

}

const rows=filteredOfficeRows();

const total=sum(rows,'amount');

const paid=sum(rows,'paid_amount');

const data=officeReportData(rows);

const w=window.open('','_blank');

if(!w){

notify('Разрешите открытие новых окон','error');

return;

}

w.opener=null;

w.document.write(`

<!DOCTYPE html>

<html lang="ru">

<head>

<meta charset="UTF-8">

<title>Офисные расходы</title>

<style>

body{
font-family:Arial;
margin:25px;
color:#17263d;
font-size:12px;
}

table{
border-collapse:collapse;
width:100%;
}

th,td{
border:1px solid #c5cbd3;
padding:8px;
}

th{
background:#e8edf3;
}

.planned td{
background:#ffe2e2;
color:#a51d1d;
}

@page{
size:A4 landscape;
margin:10mm;
}

@media print{

button{display:none}

tr{break-inside:avoid}

thead{display:table-header-group}

*{
print-color-adjust:exact;
-webkit-print-color-adjust:exact;
}

}

</style>

</head>

<body>

<h1>FG GROUP</h1>

<h2>Офисные расходы</h2>

<p>

Период:

${esc(officeFrom||'Все даты')}

—

${esc(officeTo||'Все даты')}

</p>

<p>

Общая сумма:

<b>${money(total)}</b>

</p>

<p>

Оплачено:

<b>${money(paid)}</b>

</p>

<p>

Задолженность:

<b>${money(total-paid)}</b>

</p>

<button onclick="window.print()">

Распечатать / Сохранить PDF

</button>

<br><br>

<table>

<thead>

<tr>

${data[0].map(h=>

'<th>'+esc(h)+'</th>'

).join('')}

</tr>

</thead>

<tbody>

${data.slice(1).map(row=>`

<tr class="${
row.includes('Запланировано')
?'planned':''
}">

${row.map(v=>

'<td>'+esc(v??'')+'</td>'

).join('')}

</tr>

`).join('')}

</tbody>

</table>

</body>

</html>

`);

w.document.close();

};

const clientPrint=printReport;
const clientExport=exportReport;

function withoutOffice(callback,context,args){

const previous=reportRows;

reportRows=function(){

return oldReportRows.apply(
this,arguments
).filter(o=>o.project_id!=null);

};

try{

return callback.apply(context,args);

}finally{

reportRows=previous;

}

}

printReport=function(clientOnly){

if(!clientOnly){

return clientPrint.apply(this,arguments);

}

return withoutOffice(
clientPrint,this,arguments
);

};

exportReport=function(clientOnly){

if(!clientOnly){

return clientExport.apply(this,arguments);

}

return withoutOffice(
clientExport,this,arguments
);

};

})();
