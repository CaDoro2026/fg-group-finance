(function(){

const oldPrintReport=printReport;
const oldExportReport=exportReport;

function clientReportInfo(){

const selection=reportSelection();

if(loadErrors.length){
notify('Данные загружены не полностью','error');
return null;
}

if(selection.from&&selection.to&&
selection.from>selection.to){
notify('Проверьте даты отчёта','error');
return null;
}

const rows=reportRows(
selection.project,
selection.from,
selection.to
);

const expenses=rows.filter(o=>
o.operation_type==='expense');

const incomes=rows.filter(o=>
o.operation_type==='income');

const groups=[

{
name:'Выполненные работы и материалы',
short:'Выполнено',
color:'#23865b',
background:'#e8f6ee',
rows:expenses.filter(o=>
o.work_status==='completed')
},

{
name:'Запланированные работы и материалы',
short:'Запланировано',
color:'#a51d1d',
background:'#ffe2e2',
rows:expenses.filter(o=>
o.work_status==='planned')
},

{
name:'Позиции без указанного статуса',
short:'Без статуса',
color:'#68788c',
background:'#f3f5f8',
rows:expenses.filter(o=>
o.work_status!=='completed'&&
o.work_status!=='planned')
}

];

groups.forEach(g=>{
g.total=sum(g.rows,'client_amount');
});

const total=sum(expenses,'client_amount');
const received=sum(incomes,'paid_amount');

return {

selection,
groups,
incomes,
total,
received,
balance:round(total-received),

missing:expenses.filter(o=>
o.client_amount==null).length,

title:selection.project
?projectName(selection.project)
:'Все объекты'

};

}

function clientTotals(r){

return [

['Получено от заказчика',
r.received],

['Потрачено по ценам заказчика',
r.groups[0].total],

['Остаток заказчика',
round(r.received-r.groups[0].total)],

['В ожидании',
r.groups[1].total],

['Общая стоимость',
r.total],

[r.balance<0?'Переплата':
'Осталось получить от заказчика',
Math.abs(r.balance)]

];

}{

return [

['Выполненные работы и материалы',
r.groups[0].total],

['Запланированные работы и материалы',
r.groups[1].total],

['Позиции без указанного статуса',
r.groups[2].total],

['Общая стоимость',r.total],

['Получено от заказчика',r.received],

[r.balance<0?'Переплата':'Остаток к оплате',
Math.abs(r.balance)]

];

}

function clientTableData(rows){

return [

[
'Дата',
'Объект',
'Категория',
'Наименование',
'Количество',
'Ед. изм.',
'Цена за единицу',
'Стоимость AZN'
],

...rows.map(o=>[

o.operation_date,
projectName(o.project_id),
categoryName(o.category_id),
o.description,
o.quantity??'',
o.unit||'',
o.client_unit_price??'',
o.client_amount??'Не указана'

])

];

}

function clientPrintTable(g){

const data=clientTableData(g.rows);

return `

<h3 style="color:${g.color}">
${esc(g.name)}
</h3>

<table>

<thead>

<tr>

${data[0].map(h=>
'<th>'+esc(h)+'</th>'
).join('')}

</tr>

</thead>

<tbody style="
background:${g.background};
color:${g.color};
">

${data.slice(1).map(row=>`

<tr>

${row.map(v=>
'<td>'+esc(v??'')+'</td>'
).join('')}

</tr>

`).join('')||
'<tr><td colspan="8">Нет позиций</td></tr>'}

</tbody>

<tfoot>

<tr style="
background:${g.background};
color:${g.color};
font-weight:bold;
">

<td colspan="7">
ИТОГО: ${esc(g.short)}
</td>

<td>${money(g.total)}</td>

</tr>

</tfoot>

</table>

`;

}

printReport=function(clientOnly){

if(!clientOnly){
return oldPrintReport.apply(this,arguments);
}

const r=clientReportInfo();

if(!r)return;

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

<title>Отчёт для заказчика</title>

<style>

body{
font-family:Arial,sans-serif;
color:#18263b;
margin:25px;
font-size:12px;
}

h1{
font-size:28px;
margin-bottom:10px;
}

h2{
font-size:21px;
}

h3{
margin-top:30px;
}

table{
width:100%;
border-collapse:collapse;
margin:15px 0 25px;
}

th,td{
border:1px solid #c4cbd3;
padding:8px;
text-align:left;
overflow-wrap:anywhere;
}

th{
background:#e8edf3;
}

.summary{
max-width:850px;
}

button{
background:#17263d;
color:white;
border:0;
border-radius:6px;
padding:12px 25px;
cursor:pointer;
}

@page{
size:A4 landscape;
margin:10mm;
}

@media print{

button{
display:none;
}

body{
margin:0;
}

thead{
display:table-header-group;
}

tr{
break-inside:avoid;
}

h3{
break-after:avoid;
}

*{
-webkit-print-color-adjust:exact;
print-color-adjust:exact;
}

}

</style>

</head>

<body>

<h1>FG GROUP</h1>

<h2>Отчёт для заказчика</h2>

<p>
Объект: <b>${esc(r.title)}</b>
</p>

<p>
Период:
${esc(r.selection.from||'Все даты')}
—
${esc(r.selection.to||'Все даты')}
</p>

<p>
Дата формирования: ${today()}
</p>

<button onclick="window.print()">
Распечатать / Сохранить PDF
</button>

<h3>Финансовые итоги</h3>

${r.missing?`
<p style="color:#a51d1d">
Внимание: у ${r.missing} позиций
не указана стоимость.
Итоговые суммы неполные.
</p>`:''}

<table class="summary">

<tbody>

${clientTotals(r).map((t,i)=>`

<tr style="
background:${i===1?'#ffe2e2':
i===0?'#e8f6ee':
i===5?'#edf1f6':'white'};

color:${i===1?'#a51d1d':'#18263b'};
">

<td>${esc(t[0])}</td>

<td><b>${money(t[1])}</b></td>

</tr>

`).join('')}

</tbody>

</table>

${r.groups.map(g=>
clientPrintTable(g)
).join('')}

<h3>Поступления от заказчика</h3>

<table>

<thead>

<tr>
<th>Дата</th>
<th>Объект</th>
<th>Получено AZN</th>
</tr>

</thead>

<tbody>

${r.incomes.map(o=>`

<tr>

<td>${esc(o.operation_date)}</td>

<td>${esc(projectName(o.project_id))}</td>

<td>${money(o.paid_amount)}</td>

</tr>

`).join('')}

</tbody>

<tfoot>

<tr>

<td colspan="2"><b>ИТОГО ПОЛУЧЕНО</b></td>

<td><b>${money(r.received)}</b></td>

</tr>

</tfoot>

</table>

<p style="margin-top:40px">

Подпись: ______________________

</p>

</body>

</html>

`);

w.document.close();

};

exportReport=function(clientOnly){

if(!clientOnly){
return oldExportReport.apply(this,arguments);
}

if(typeof XLSX==='undefined'){
notify('Excel не загрузился','error');
return;
}

const r=clientReportInfo();

if(!r)return;

const wb=XLSX.utils.book_new();

addExcelSheet(wb,'Финансовые итоги',[

['FG GROUP',r.title],

['Дата отчёта',today()],

['Период от',r.selection.from||'Все даты'],

['Период до',r.selection.to||'Все даты'],

['Показатель','Сумма AZN'],

...clientTotals(r),

['Позиций без указанной цены',r.missing]

]);

for(const g of r.groups){

const data=clientTableData(g.rows);

data.push([

'ИТОГО','','','','','','',g.total

]);

addExcelSheet(wb,g.short,data);

}

addExcelSheet(wb,'Поступления',[

['Дата','Объект','Получено AZN'],

...r.incomes.map(o=>[

o.operation_date,
projectName(o.project_id),
n(o.paid_amount)

]),

['ИТОГО','',r.received]

]);

XLSX.writeFile(wb,

'Отчёт_заказчику_'+

r.title.replace(/[\\/:*?"<>|]/g,'_')+

'_'+today()+'.xlsx'

);

};

})();
