(function () {
  "use strict";

  const originalRender = renderProjectDetail;
  const states = new Map();

  const columns = [
    ["Дата", o => o.operation_date || ""],
    ["Категория", o => categoryName(o.category_id)],
    ["Материал / работа", o => o.description || ""],
    ["Поставщик / мастер", o => o.partner_name || ""],
    ["Количество", o => o.quantity ?? ""],
    ["Ед. изм.", o => o.unit || ""],
    ["Наша цена / ед.", o => o.unit_cost ?? ""],
    ["Цена клиента / ед.", o => o.client_unit_price ?? ""],
    ["Наш расход", o => n(o.amount)],
    ["Цена клиенту", o => o.client_amount ?? ""],
    ["Прибыль", o => o.client_amount == null
      ? "" : round(n(o.client_amount) - n(o.amount))],
    ["Оплачено", o => n(o.paid_amount)],
    ["Долг", o => round(n(o.amount) - n(o.paid_amount))],
    ["Номер документа", o => o.document_number || ""],
    ["Чеки", o => docsFor(o.id).length ? "Есть" : "Нет"]
  ];

  const style = document.createElement("style");

  style.textContent = `
    #fgExpenseTable table {
      min-width: 1900px;
    }

    #fgExpenseTable th {
      vertical-align: top;
      white-space: nowrap;
      background: #17263d;
      color: white;
    }

    #fgExpenseTable th select {
      margin-top: 8px;
      min-width: 115px;
      padding: 6px;
      font-size: 12px;
      background: white;
      color: #17263d;
    }

    #fgExpenseTable th button {
      padding: 4px;
      background: transparent;
      color: white;
    }

    #fgExpenseTable td {
      white-space: nowrap;
    }

    #fgExpenseTable tbody tr:hover {
      background: #fff6df;
    }

    #fgExpenseTable tfoot td {
      font-weight: bold;
      background: #e7edf5;
      border-top: 2px solid #c5a15b;
    }

    .fg-filter-info {
      padding: 12px;
      background: #edf1f6;
      border-radius: 8px;
      margin: 10px 0;
    }

    .fg-filter-tools {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 12px 0;
    }

    .fg-filter-tools input {
      width: 180px;
    }
  `;

  document.head.appendChild(style);

  function state() {
    const key = String(activeProject);

    if (!states.has(key)) {
      states.set(key, {
        filters: {},
        sort: 0,
        direction: -1,
        search: "",
        from: "",
        to: ""
      });
    }

    return states.get(key);
  }

  function expenseRows() {
    return projectRows().filter(
      o => o.operation_type === "expense"
    );
  }

  function filteredRows() {
    const s = state();

    const rows = expenseRows().filter(o => {

      if (s.from && o.operation_date < s.from)
        return false;

      if (s.to && o.operation_date > s.to)
        return false;

      if (s.search) {
        const text = columns.map(
          c => String(c[1](o))
        ).join(" ").toLowerCase();

        if (!text.includes(s.search.toLowerCase()))
          return false;
      }

      return Object.entries(s.filters).every(
        ([index, value]) =>
          String(columns[Number(index)][1](o)) === value
      );
    });

    rows.sort((a, b) => {
      const get = columns[s.sort][1];
      const x = get(a);
      const y = get(b);

      if (typeof x === "number" &&
          typeof y === "number") {
        return (x - y) * s.direction;
      }

      return String(x).localeCompare(
        String(y), "ru", { numeric: true }
      ) * s.direction;
    });

    return rows;
  }

  window.fgSetFilter = function (index, value) {
    const s = state();

    if (value === "") {
      delete s.filters[index];
    } else {
      s.filters[index] = JSON.parse(value);
    }

    renderFilteredExpenses();
  };

  window.fgSort = function (index) {
    const s = state();

    if (s.sort === index) {
      s.direction *= -1;
    } else {
      s.sort = index;
      s.direction = 1;
    }

    renderFilteredExpenses();
  };

  window.fgSearch = function (value) {
    state().search = value;
    renderFilteredExpenses();
  };

  window.fgDateFilter = function (key, value) {
    state()[key] = value;
    renderFilteredExpenses();
  };

  window.fgResetFilters = function () {
    states.delete(String(activeProject));

    document.getElementById("fgSearch").value = "";
    document.getElementById("fgFrom").value = "";
    document.getElementById("fgTo").value = "";

    renderFilteredExpenses();
  };

  function filterOptions(index) {
    const selected = state().filters[index];

    const values = [...new Set(
      expenseRows().map(
        o => String(columns[index][1](o))
      )
    )].sort((a, b) =>
      a.localeCompare(b, "ru", { numeric: true })
    );

    return '<option value="">Все</option>' +
      values.map(v => `
        <option
          value="${esc(JSON.stringify(v))}"
          ${selected === v ? "selected" : ""}>
          ${esc(v || "Пусто")}
        </option>
      `).join("");
  }

  function totals(rows) {
    return {
      cost: sum(rows, "amount"),
      client: sum(rows, "client_amount"),
      paid: sum(rows, "paid_amount"),
      debt: round(
        sum(rows, "amount") -
        sum(rows, "paid_amount")
      ),
      profit: round(
        sum(rows, "client_amount") -
        sum(rows, "amount")
      ),
      missing: rows.some(
        o => o.client_amount == null
      )
    };
  }

  function renderFilteredExpenses() {
    const target = document.getElementById(
      "fgExpenseTable"
    );

    if (!target) return;

    const rows = filteredRows();
    const s = state();
    const t = totals(rows);

    const headers = columns.map((c, i) => `
      <th>
        <button onclick="fgSort(${i})">
          ${esc(c[0])}
          ${s.sort === i
            ? (s.direction === 1 ? "▲" : "▼")
            : "↕"}
        </button>

        <select onchange="
          fgSetFilter(${i}, this.value)">
          ${filterOptions(i)}
        </select>
      </th>
    `).join("");

    const body = rows.map(o => {

      const cells = columns.map((c, i) => {
        const value = c[1](o);

        if (i === 14) {
          return `<td>${documentButtons(o.id)}</td>`;
        }

        if (i >= 6 && i <= 12) {
          return `<td>${
            value === "" ? "—" : money(value)
          }</td>`;
        }

        return `<td>${esc(value || (
          value === 0 ? 0 : "—"
        ))}</td>`;
      }).join("");

      return `
        <tr>
          ${cells}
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
      `;
    }).join("");

    target.innerHTML = `
      <div class="fg-filter-info">
        Показано: <b>${rows.length}</b>
        из ${expenseRows().length} записей
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              ${headers}
              <th>Действия</th>
            </tr>
          </thead>

          <tbody>
            ${body || `
              <tr>
                <td colspan="16">
                  Нет подходящих расходов
                </td>
              </tr>
            `}
          </tbody>

          <tfoot>
            <tr>
              <td colspan="8">ИТОГО</td>
              <td>${money(t.cost)}</td>
              <td>${money(t.client)}</td>
              <td>${t.missing
                ? "Не определена"
                : money(t.profit)}</td>
              <td>${money(t.paid)}</td>
              <td>${money(t.debt)}</td>
              <td colspan="3"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  window.fgExportFiltered = function () {

    if (typeof XLSX === "undefined") {
      notify("Библиотека Excel не загрузилась", "error");
      return;
    }

    if (loadErrors.some(
      e => e.startsWith("financial_operations:")
    )) {
      notify("Данные загружены не полностью", "error");
      return;
    }

    const rows = filteredRows();
    const t = totals(rows);

    const data = [
      columns.map(c => c[0]),
      ...rows.map(o => columns.map(c => c[1](o)))
    ];

    const ws = XLSX.utils.aoa_to_sheet(data);

    ws["!cols"] = columns.map((c, i) => ({
      wch: i === 2 || i === 3 ? 35 : 20
    }));

    ws["!autofilter"] = {
      ref: ws["!ref"]
    };

    const totalData = [
      ["Показатель", "Сумма AZN"],
      ["Количество записей", rows.length],
      ["Наши расходы", t.cost],
      ["Стоимость клиенту", t.client],
      ["Прибыль", t.missing
        ? "Не определена" : t.profit],
      ["Фактически оплачено", t.paid],
      ["Задолженность", t.debt]
    ];

    const summarySheet =
      XLSX.utils.aoa_to_sheet(totalData);

    summarySheet["!cols"] = [
      { wch: 35 },
      { wch: 22 }
    ];

    const wb = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      wb, ws, "Расходы"
    );

    XLSX.utils.book_append_sheet(
      wb, summarySheet, "Итого"
    );

    XLSX.writeFile(
      wb,
      "Расходы_" +
      projectName(activeProject).replace(
        /[\\/:*?"<>|]/g, "_"
      ) +
      "_" + today() + ".xlsx"
    );
  };

  renderProjectDetail = function () {

    originalRender();

    if (activeProject === null) return;

    const heading = Array.from(
      document.querySelectorAll("#content h3")
    ).find(
      h => h.textContent.trim() === "Расходы объекта"
    );

    if (!heading) return;

    const panel = heading.closest(".panel");

    if (!panel) return;

    const s = state();

    panel.innerHTML = `
      <h3>Расходы объекта</h3>

      <div class="fg-filter-tools">

        <div>
          <label>Поиск</label>
          <input id="fgSearch"
            placeholder="По всем столбцам"
            value="${esc(s.search)}"
            oninput="fgSearch(this.value)">
        </div>

        <div>
          <label>Дата от</label>
          <input id="fgFrom" type="date"
            value="${esc(s.from)}"
            onchange="fgDateFilter(
              'from', this.value
            )">
        </div>

        <div>
          <label>Дата до</label>
          <input id="fgTo" type="date"
            value="${esc(s.to)}"
            onchange="fgDateFilter(
              'to', this.value
            )">
        </div>

      </div>

      <div class="actions">

        <button class="light"
          onclick="fgResetFilters()">
          Сбросить фильтры
        </button>

        <button class="gold"
          onclick="fgExportFiltered()">
          Скачать выбранное в Excel
        </button>

      </div>

      <div id="fgExpenseTable"></div>
    `;

    renderFilteredExpenses();
  };

})();
