(function () {
  "use strict";

  const originalForm = operationForm;
  const originalType = operationType;
  const originalEdit = editOperation;
  const originalRender = renderProjectDetail;

  function received(o) {
    return round(operations.filter(p =>
      p.operation_type === "income" &&
      same(p.client_charge_id, o.id) &&
      same(p.project_id, o.project_id)
    ).reduce((s, p) => s + n(p.paid_amount), 0));
  }

  function outstanding(o) {
    return round(Math.max(
      0, n(o.client_amount) - received(o)
    ));
  }

  function status(o) {
    if (o.client_amount == null)
      return "Цена не указана";

    if (outstanding(o) === 0)
      return "Оплачено";

    if (received(o) > 0)
      return "Частично оплачено";

    return "В ожидании оплаты";
  }

  function statusClass(o) {
    if (status(o) === "Оплачено")
      return "green";

    if (status(o) === "Частично оплачено")
      return "fg-orange";

    return "red";
  }

  const style = document.createElement("style");

  style.textContent = `
    .fg-orange {
      color: #d18a16;
      font-weight: bold;
    }

    .fg-payment-panel {
      background: white;
      border: 1px solid #e3e8ef;
      border-radius: 12px;
      padding: 18px;
      margin: 16px 0;
    }

    .fg-payment-panel th {
      background: #17263d;
      color: white;
      white-space: nowrap;
    }

    .fg-payment-panel td {
      white-space: nowrap;
    }

    .fg-payment-panel select {
      margin-top: 8px;
    }

    .fg-payment-modal {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,.55);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .fg-payment-box {
      background: white;
      padding: 25px;
      border-radius: 14px;
      width: 100%;
      max-width: 500px;
      max-height: 90vh;
      overflow: auto;
    }

    .fg-payment-box input,
    .fg-payment-box select {
      margin-bottom: 15px;
    }

    .fg-payment-total {
      background: #edf1f6;
      padding: 15px;
      border-radius: 8px;
      margin: 12px 0;
      line-height: 1.8;
    }
  `;

  document.head.appendChild(style);

  operationForm = function (inProject) {

    const html = originalForm(inProject);

    return html.replace(
      '<div id="quantityField">',
      `
      <div id="fgKindField">
        <label>Вид расхода</label>
        <select id="fgExpenseKind"
          onchange="fgWorkFields()">
          <option value="material">Материалы</option>
          <option value="work">Работы мастеров</option>
          <option value="transport">Транспорт</option>
          <option value="equipment">Оборудование</option>
          <option value="other">Прочие расходы</option>
        </select>
      </div>

      <div id="fgWorkStatusField">
        <label>Статус работы</label>
        <select id="fgWorkStatus">
          <option value="planned">Запланировано</option>
          <option value="in_progress">В процессе</option>
          <option value="completed">Выполнено</option>
        </select>
      </div>

      <div id="fgWorkDateField">
        <label>Дата выполнения работы</label>
        <input id="fgWorkDate" type="date">
      </div>

      <div id="fgMasterField">
        <label>Имя мастера</label>
        <input id="fgMaster"
          list="partnerList">
      </div>

      <div id="fgClientStatusField" class="full">
        <label>Статус оплаты заказчиком</label>
        <strong id="fgClientStatus" class="red">
          В ожидании оплаты
        </strong>
      </div>

      <div id="quantityField">
      `
    );
  };

  window.fgWorkFields = function () {

    const expense = val("opType") === "expense";
    const work = val("fgExpenseKind") === "work";

    [
      "fgKindField",
      "fgClientStatusField"
    ].forEach(id => {
      el(id)?.classList.toggle("hidden", !expense);
    });

    [
      "fgWorkStatusField",
      "fgWorkDateField",
      "fgMasterField"
    ].forEach(id => {
      el(id)?.classList.toggle(
        "hidden", !expense || !work
      );
    });
  };

  operationType = function () {
    originalType();
    fgWorkFields();
  };

  editOperation = function (id) {

    originalEdit(id);

    const o = operations.find(
      x => same(x.id, id)
    );

    if (!o) return;

    if (el("fgExpenseKind"))
      el("fgExpenseKind").value =
        o.expense_kind || "material";

    if (el("fgWorkStatus"))
      el("fgWorkStatus").value =
        o.work_status || "planned";

    if (el("fgWorkDate"))
      el("fgWorkDate").value =
        o.work_date || "";

    if (el("fgMaster"))
      el("fgMaster").value =
        o.master_name || "";

    if (el("fgClientStatus")) {
      el("fgClientStatus").textContent = status(o);
      el("fgClientStatus").className = statusClass(o);
    }

    fgWorkFields();
  };

  saveOperation = async function (btn) {

    const type = val("opType");
    const expense = type === "expense";

    const existing = operations.find(
      o => same(o.id, editingOperation)
    );

    if (existing && existing.operation_type !== type) {
      notify(
        "Нельзя изменять тип сохранённой операции",
        "error"
      );
      return;
    }

    const project = currentPage === "projects"
      ? activeProject
      : val("opProject");

    const q = n(val("opQuantity"));

    const uc = val("opUnitCost") === ""
      ? null : n(val("opUnitCost"));

    const cp = val("opClientUnit") === ""
      ? null : n(val("opClientUnit"));

    if (expense) {

      if (!Number.isFinite(q) || q <= 0 ||
          (uc !== null && uc < 0) ||
          (cp !== null && cp < 0)) {
        notify(
          "Проверьте количество и цены",
          "error"
        );
        return;
      }

      calculateUnits();
    }

    const amount = n(val("opAmount"));

    const client = val("opClient") === ""
      ? null : n(val("opClient"));

    const paid = n(val("opPaid"));

    if (
      !val("opDescription") ||
      !val("opDate") ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(paid) ||
      paid < 0 ||
      paid > amount ||
      (expense && project && client === null) ||
      (client !== null && (
        !Number.isFinite(client) || client < 0
      ))
    ) {
      notify(
        "Проверьте описание, дату и суммы",
        "error"
      );
      return;
    }

    if (existing && expense &&
        received(existing) > n(client)) {
      notify(
        "Цена клиенту меньше уже полученной оплаты",
        "error"
      );
      return;
    }

    if (existing?.client_charge_id) {

      const charge = operations.find(
        o => same(o.id, existing.client_charge_id)
      );

      if (!charge ||
          !same(charge.project_id, project) ||
          round(received(charge) -
            n(existing.paid_amount) + paid)
            > n(charge.client_amount)) {

        notify(
          "Проверьте сумму и объект связанной оплаты",
          "error"
        );

        return;
      }
    }

    if (existing && expense &&
        !same(existing.project_id, project) &&
        operations.some(p =>
          same(p.client_charge_id, existing.id)
        )) {
      notify(
        "Нельзя менять объект позиции с оплатами",
        "error"
      );
      return;
    }

    const files = Array.from(
      el("opFiles").files || []
    );

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf"
    ];

    if (files.some(f =>
      f.size > 20971520 ||
      !allowed.includes(f.type)
    )) {
      notify(
        "Допустимы JPG, PNG, WEBP и PDF до 20 МБ",
        "error"
      );
      return;
    }

    if (files.length && !receiptAccess) {
      notify(
        "Нет разрешения на загрузку чеков",
        "error"
      );
      return;
    }

    const docNumber = val("opDocNumber");

    if (docNumber && operations.some(o =>
      !same(o.id, editingOperation) &&
      o.document_number === docNumber &&
      (o.partner_name || "").toLowerCase() ===
      val("opPartner").toLowerCase()
    )) {
      if (!confirm(
        "Такой номер документа уже существует. Продолжить?"
      )) return;
    }

    const kind = expense
      ? val("fgExpenseKind") || "material"
      : null;

    const work = expense && kind === "work";

    const data = {
      operation_type: type,

      project_id: project
        ? Number(project) : null,

      category_id: val("opCategory")
        ? Number(val("opCategory")) : null,

      operation_date: val("opDate"),
      description: val("opDescription"),
      partner_name: val("opPartner"),

      quantity: expense ? q : null,
      unit: expense ? val("opUnit") : null,

      unit_cost: expense ? uc : null,

      client_unit_price: expense
        ? cp : null,

      amount: amount,

      client_amount: expense
        ? client : null,

      paid_amount: paid,

      payment_method: val("opMethod"),

      payment_status: paid === amount
        ? "Оплачено"
        : paid > 0
          ? "Частично оплачено"
          : "Начислено",

      document_number: docNumber || null,

      expense_kind: kind,

      work_status: work
        ? val("fgWorkStatus") : null,

      work_date: work
        ? val("fgWorkDate") || null : null,

      master_name: work
        ? val("fgMaster") || val("opPartner")
        : null
    };

    btn.disabled = true;

    try {

      const query = db.from(
        "financial_operations"
      );

      const result = editingOperation === null
        ? await query.insert(data).select().single()
        : await query.update(data)
            .eq("id", editingOperation)
            .select().single();

      if (result.error) {
        notify(result.error.message, "error");
        return;
      }

      const errors = await uploadDocuments(
        result.data.id, files
      );

      editingOperation = null;

      await refresh();

      if (errors.length) {
        notify(
          "Операция сохранена. Ошибки загрузки чеков: " +
          errors.join("; "),
          "error"
        );
      } else {
        notify("Операция успешно сохранена");
      }

    } catch (e) {

      notify(e.message, "error");

    } finally {

      btn.disabled = false;

    }
  };

  window.fgClosePayment = function () {
    el("fgPaymentModal")?.remove();
  };

  window.fgOpenPayment = function (id) {

    const o = operations.find(
      x => same(x.id, id)
    );

    if (!o || outstanding(o) <= 0) return;

    fgClosePayment();

    const modal = document.createElement("div");

    modal.id = "fgPaymentModal";
    modal.className = "fg-payment-modal";

    modal.innerHTML = `
      <div class="fg-payment-box">

        <h2>Получить оплату</h2>

        <p>${esc(projectName(o.project_id))}</p>
        <p>${esc(o.description)}</p>

        <div class="fg-payment-total">
          Цена клиенту:
          <b>${money(o.client_amount)}</b>

          <br>

          Уже получено:
          <b>${money(received(o))}</b>

          <br>

          Осталось получить:
          <b class="red">
            ${money(outstanding(o))}
          </b>
        </div>

        <label>Сумма оплаты AZN</label>

        <input id="fgPayAmount"
          type="number"
          min="0.01"
          step="0.01"
          max="${outstanding(o)}"
          value="${outstanding(o)}">

        <label>Дата оплаты</label>

        <input id="fgPayDate"
          type="date"
          value="${today()}">

        <label>Способ оплаты</label>

        <select id="fgPayMethod">
          <option>Наличные</option>
          <option>Банковский перевод</option>
          <option>Карта</option>
        </select>

        <label>Заказчик</label>

        <input id="fgPayCustomer"
          list="fgCustomerList">

        <datalist id="fgCustomerList">
          ${customers.map(c => `
            <option value="${esc(c.name)}">
            </option>
          `).join("")}
        </datalist>

        <label>Комментарий</label>

        <input id="fgPayComment">

        <div class="actions">

          <button class="gold"
            onclick="fgReceivePayment(
              ${Number(o.id)}, this
            )">
            Подтвердить оплату
          </button>

          <button class="light"
            onclick="fgClosePayment()">
            Отмена
          </button>

        </div>

      </div>
    `;

    document.body.appendChild(modal);
  };

  window.fgReceivePayment = async function (
    id, btn
  ) {

    const amount = round(n(val("fgPayAmount")));
    const date = val("fgPayDate");
    const method = val("fgPayMethod");
    const customer = val("fgPayCustomer");
    const comment = val("fgPayComment");

    btn.disabled = true;

    try {

      await loadAll();

      if (loadErrors.some(e =>
        e.startsWith("financial_operations:")
      )) {
        notify(
          "Не удалось проверить остаток задолженности",
          "error"
        );
        return;
      }

      const o = operations.find(
        x => same(x.id, id)
      );

      if (!o ||
          o.operation_type !== "expense" ||
          !o.project_id ||
          !date ||
          !Number.isFinite(amount) ||
          amount <= 0 ||
          amount > outstanding(o)) {

        alert("Проверьте сумму оплаты и дату");
        return;
      }

      const category = categories.find(
        c => c.type === "income" &&
        c.name === "Оплата заказчика"
      );

      const { error } = await db
        .from("financial_operations")
        .insert({

          operation_type: "income",

          project_id: o.project_id,

          category_id: category
            ? category.id : null,

          description:
            "Оплата заказчика: " +
            o.description +
            (comment ? " / " + comment : ""),

          partner_name: customer,

          operation_date: date,

          amount: amount,

          paid_amount: amount,

          payment_method: method,

          payment_status: "Оплачено",

          client_charge_id: o.id

        });

      if (error) {
        alert(error.message);
        return;
      }

      fgClosePayment();

      await refresh();

      notify("Оплата заказчика сохранена");

    } catch (e) {

      alert(e.message);

    } finally {

      btn.disabled = false;

    }
  };

  const paymentStates = new Map();

  function paymentState() {

    const key = String(activeProject);

    if (!paymentStates.has(key)) {

      paymentStates.set(key, {
        status: "",
        kind: "",
        work: "",
        search: ""
      });

    }

    return paymentStates.get(key);
  }

  function kindName(o) {

    const names = {
      material: "Материалы",
      work: "Работы мастеров",
      transport: "Транспорт",
      equipment: "Оборудование",
      other: "Прочие расходы"
    };

    return names[o.expense_kind || "material"]
      || "Прочие расходы";
  }

  function workName(o) {

    const names = {
      planned: "Запланировано",
      in_progress: "В процессе",
      completed: "Выполнено"
    };

    return names[o.work_status] || "—";
  }

  function paymentRows() {

    const s = paymentState();

    return projectRows().filter(o =>

      o.operation_type === "expense" &&

      (!s.status || status(o) === s.status) &&

      (!s.kind || kindName(o) === s.kind) &&

      (!s.work || workName(o) === s.work) &&

      (!s.search || [
        o.description,
        o.partner_name,
        o.master_name,
        categoryName(o.category_id)
      ].join(" ").toLowerCase()
        .includes(s.search.toLowerCase()))

    );
  }

  window.fgPaymentFilter = function (key, value) {

    paymentState()[key] = value;

    renderPaymentTable();
  };

  window.fgResetPayments = function () {

    paymentStates.delete(String(activeProject));

    renderProjectDetail();
  };

  function selectOptions(values, selected) {

    return '<option value="">Все</option>' +

      values.map(v => `
        <option value="${esc(v)}"
          ${v === selected ? "selected" : ""}>
          ${esc(v)}
        </option>
      `).join("");
  }

  function renderPaymentTable() {

    const target = el("fgPaymentResults");

    if (!target) return;

    const rows = paymentRows();
    const s = paymentState();

    const totalClient = sum(rows, "client_amount");

    const totalReceived = rows.reduce(
      (a, o) => a + received(o), 0
    );

    const totalDebt = rows.reduce(
      (a, o) => a + outstanding(o), 0
    );

    const missing = rows.some(
      o => o.client_amount == null
    );

    target.innerHTML = `

      <div class="fg-payment-total">

        Позиций: <b>${rows.length}</b>

        &nbsp; | &nbsp;

        Начислено клиенту:
        <b>${money(totalClient)}</b>

        &nbsp; | &nbsp;

        Получено:
        <b class="green">
          ${money(totalReceived)}
        </b>

        &nbsp; | &nbsp;

        Ожидается:
        <b class="red">
          ${money(totalDebt)}
        </b>

        ${missing
          ? "<p>Есть позиции без цены клиенту.</p>"
          : ""}

      </div>

      <div class="table-wrap">

        <table>

          <thead>

            <tr>

              <th>Дата</th>

              <th>
                Вид расхода

                <select onchange="
                  fgPaymentFilter('kind',this.value)
                ">
                  ${selectOptions([
                    "Материалы",
                    "Работы мастеров",
                    "Транспорт",
                    "Оборудование",
                    "Прочие расходы"
                  ], s.kind)}
                </select>

              </th>

              <th>Материал / работа</th>

              <th>Мастер / поставщик</th>

              <th>
                Статус работы

                <select onchange="
                  fgPaymentFilter('work',this.value)
                ">
                  ${selectOptions([
                    "Запланировано",
                    "В процессе",
                    "Выполнено"
                  ], s.work)}
                </select>

              </th>

              <th>Дата выполнения</th>

              <th>Наш расход</th>

              <th>Цена клиенту</th>

              <th>Получено от клиента</th>

              <th>Долг клиента</th>

              <th>
                Статус оплаты

                <select onchange="
                  fgPaymentFilter('status',this.value)
                ">
                  ${selectOptions([
                    "В ожидании оплаты",
                    "Частично оплачено",
                    "Оплачено",
                    "Цена не указана"
                  ], s.status)}
                </select>

              </th>

              <th>Действия</th>

            </tr>

          </thead>

          <tbody>

            ${rows.map(o => `

              <tr>

                <td>${esc(o.operation_date)}</td>

                <td>${esc(kindName(o))}</td>

                <td>${esc(o.description)}</td>

                <td>
                  ${esc(
                    o.master_name ||
                    o.partner_name || ""
                  )}
                </td>

                <td>${esc(workName(o))}</td>

                <td>${esc(o.work_date || "—")}</td>

                <td>${money(o.amount)}</td>

                <td>
                  ${o.client_amount == null
                    ? "—"
                    : money(o.client_amount)}
                </td>

                <td class="green">
                  ${money(received(o))}
                </td>

                <td class="red">
                  ${o.client_amount == null
                    ? "—"
                    : money(outstanding(o))}
                </td>

                <td class="${statusClass(o)}">
                  <b>${status(o)}</b>
                </td>

                <td>

                  ${outstanding(o) > 0 ? `

                    <button class="gold"
                      onclick="fgOpenPayment(
                        ${Number(o.id)}
                      )">
                      Получить оплату
                    </button>

                  ` : ""}

                  <button class="light"
                    onclick="editOperation(
                      ${Number(o.id)}
                    )">
                    Изменить
                  </button>

                </td>

              </tr>

            `).join("") || `

              <tr>
                <td colspan="12">
                  Нет подходящих записей
                </td>
              </tr>

            `}

          </tbody>

          <tfoot>

            <tr>

              <td colspan="6"><b>ИТОГО</b></td>

              <td><b>
                ${money(sum(rows, "amount"))}
              </b></td>

              <td><b>
                ${money(totalClient)}
              </b></td>

              <td class="green"><b>
                ${money(totalReceived)}
              </b></td>

              <td class="red"><b>
                ${money(totalDebt)}
              </b></td>

              <td colspan="2"></td>

            </tr>

          </tfoot>

        </table>

      </div>

    `;
  }

  window.fgExportPayments = function (internal) {

    if (typeof XLSX === "undefined") {

      notify(
        "Библиотека Excel не загрузилась",
        "error"
      );

      return;
    }

    if (loadErrors.some(e =>
      e.startsWith("financial_operations:")
    )) {
      notify("Данные загружены не полностью", "error");
      return;
    }

    const rows = paymentRows();

    const headers = [

      "Дата",
      "Объект",
      "Вид расхода",
      "Материал / работа",
      "Статус работы",
      "Дата выполнения",
      "Количество",
      "Единица измерения",
      "Цена клиенту",
      "Получено от клиента",
      "Долг клиента",
      "Статус оплаты"

    ];

    if (internal) {

      headers.push(
        "Мастер / поставщик",
        "Наша себестоимость",
        "Прибыль",
        "Оплачено поставщику"
      );

    }

    const data = rows.map(o => {

      const r = [

        o.operation_date,
        projectName(o.project_id),
        kindName(o),
        o.description,
        workName(o),
        o.work_date || "",
        o.quantity ?? "",
        o.unit || "",
        o.client_amount == null
          ? "" : n(o.client_amount),
        received(o),
        o.client_amount == null
          ? "" : outstanding(o),
        status(o)

      ];

      if (internal) {

        r.push(

          o.master_name || o.partner_name || "",
          n(o.amount),

          o.client_amount == null
            ? ""
            : round(
              n(o.client_amount) - n(o.amount)
            ),

          n(o.paid_amount)

        );
      }

      return r;
    });

    const ws = XLSX.utils.aoa_to_sheet([
      headers,
      ...data
    ]);

    ws["!autofilter"] = {
      ref: ws["!ref"]
    };

    ws["!cols"] = headers.map(h => ({
      wch: Math.max(20, h.length + 3)
    }));

    const wb = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      wb, ws, "Оплаты и работы"
    );

    const totals = [

      ["Показатель", "Сумма AZN"],

      ["Начислено клиенту",
        sum(rows, "client_amount")],

      ["Получено от клиента",
        rows.reduce(
          (a, o) => a + received(o), 0
        )],

      ["Ожидается оплата",
        rows.reduce(
          (a, o) => a + outstanding(o), 0
        )]

    ];

    if (internal) {

      totals.push(
        ["Наша себестоимость",
          sum(rows, "amount")],

        ["Прибыль",
          rows.some(o => o.client_amount == null)
            ? "Не определена"
            : round(
              sum(rows, "client_amount") -
              sum(rows, "amount")
            )]
      );
    }

    const summarySheet =
      XLSX.utils.aoa_to_sheet(totals);

    summarySheet["!cols"] = [
      { wch: 35 },
      { wch: 25 }
    ];

    XLSX.utils.book_append_sheet(
      wb, summarySheet, "Итого"
    );

    XLSX.writeFile(

      wb,

      (internal
        ? "Внутренний_отчёт_"
        : "Отчёт_клиенту_") +

      projectName(activeProject).replace(
        /[\\/:*?"<>|]/g, "_"
      ) +

      "_" + today() + ".xlsx"

    );
  };

  renderProjectDetail = function () {

    originalRender();

    if (activeProject === null) return;

    const content = el("content");

    if (!content) return;

    const s = paymentState();

    const panel = document.createElement("div");

    panel.className = "fg-payment-panel";

    panel.innerHTML = `

      <h2>Оплаты заказчика и выполненные работы</h2>

      <div class="actions">

        <button class="gold"
          onclick="fgPaymentFilter(
            'status','В ожидании оплаты'
          )">
          В ожидании оплаты
        </button>

        <button
          onclick="fgPaymentFilter(
            'status','Частично оплачено'
          )">
          Частично оплачено
        </button>

        <button style="background:#23865b"
          onclick="fgPaymentFilter(
            'status','Оплачено'
          )">
          Оплачено
        </button>

        <button class="light"
          onclick="fgPaymentFilter(
            'work','Выполнено'
          )">
          Выполненные работы
        </button>

        <button class="light"
          onclick="fgResetPayments()">
          Показать всё
        </button>

      </div>

      <label>Поиск по материалам и мастерам</label>

      <input
        value="${esc(s.search)}"
        placeholder="Введите название или имя"
        oninput="fgPaymentFilter(
          'search',this.value
        )">

      <div class="actions">

        <button class="gold"
          onclick="fgExportPayments(true)">
          Excel — внутренний отчёт
        </button>

        <button
          onclick="fgExportPayments(false)">
          Excel — отчёт клиенту
        </button>

      </div>

      <div id="fgPaymentResults"></div>

    `;

    const heading = Array.from(
      content.querySelectorAll("h3")
    ).find(h =>
      h.textContent.trim() === "Расходы объекта"
    );

    const expensePanel = heading?.closest(".panel");

    if (expensePanel) {

      expensePanel.after(panel);

    } else {

      content.appendChild(panel);

    }

    renderPaymentTable();

  };

})();
