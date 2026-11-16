document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("finance-record-form");
  const type = document.getElementById("finance-record-type");
  const studentId = document.getElementById("finance-student-id");
  const studentField = document.getElementById("finance-student-field");
  const feedback = document.getElementById("finance-feedback");
  let csrfToken = "";
  const formatter = new Intl.NumberFormat(undefined, {minimumFractionDigits:2, maximumFractionDigits:2});
  const labelByType = {fee:"Student fee", payment:"Student payment", income:"Other income", expense:"Expense"};

  function showFeedback(message, isError = false) {
    feedback.textContent = message;
    feedback.classList.toggle("role-feedback-error", isError);
  }

  async function request(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body) headers.set("Content-Type", "application/json");
    if (csrfToken && options.method && options.method !== "GET") headers.set("X-CSRF-Token", csrfToken);
    const response = await fetch(url, {...options, headers, credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The finance service returned an unreadable response. Open this site through its configured PHP server, not a file:// preview.");
    }
    if (!response.ok) throw new Error(data.error || "The finance request failed.");
    return data;
  }

  function renderRecords(records) {
    const body = document.getElementById("finance-records");
    if (!records.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 6;
      cell.textContent = "No transactions have been recorded.";
      row.append(cell);
      body.replaceChildren(row);
      return;
    }
    body.replaceChildren(...records.map(record => {
      const row = document.createElement("tr");
      const student = record.student_id
        ? `${record.student_id}${record.first_name ? ` · ${record.first_name} ${record.last_name}` : ""}`
        : "—";
      for (const value of [
        record.record_date,
        labelByType[record.record_type] || record.record_type,
        student,
        record.description,
        formatter.format(Number(record.amount)),
        record.entered_by
      ]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    }));
  }

  async function refresh() {
    const data = await request("api/finance.php");
    const previousStudent = studentId.value;
    const studentOptions = [new Option("Select a student", "")];
    data.students.forEach(student => {
      studentOptions.push(new Option(
        `${student.first_name} ${student.last_name} (${student.student_id})`,
        student.student_id
      ));
    });
    studentId.replaceChildren(...studentOptions);
    if (data.students.some(student => student.student_id === previousStudent)) {
      studentId.value = previousStudent;
    }
    document.getElementById("finance-total-fees").textContent = formatter.format(Number(data.totals.fees));
    document.getElementById("finance-total-payments").textContent = formatter.format(Number(data.totals.payments));
    document.getElementById("finance-total-balance").textContent = formatter.format(Number(data.totals.balance));
    document.getElementById("finance-total-income").textContent = formatter.format(Number(data.totals.income));
    document.getElementById("finance-total-expenses").textContent = formatter.format(Number(data.totals.expenses));
    renderRecords(data.records);
  }

  function localDate() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  }

  window.addEventListener("adonai:admin-session", event => {
    csrfToken = event.detail.csrf;
    refresh().catch(error => showFeedback(error.message, true));
  });

  function updateStudentRequirement() {
    const needsStudent = ["fee", "payment"].includes(type.value);
    studentField.hidden = !needsStudent;
    studentId.required = needsStudent;
  }
  type.addEventListener("change", updateStudentRequirement);
  updateStudentRequirement();
  document.getElementById("finance-record-date").value = localDate();

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await request("api/finance.php", {
        method:"POST",
        body:JSON.stringify({
          record_type:type.value,
          student_id:studentId.value.trim(),
          description:document.getElementById("finance-description").value.trim(),
          amount:document.getElementById("finance-amount").value,
          record_date:document.getElementById("finance-record-date").value
        })
      });
      form.reset();
      document.getElementById("finance-record-date").value = localDate();
      updateStudentRequirement();
      showFeedback("Transaction saved.");
      await refresh();
    } catch (error) {
      showFeedback(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });
});
