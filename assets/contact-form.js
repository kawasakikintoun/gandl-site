(() => {
  const form = document.querySelector("#contact-form");
  const status = document.querySelector("#form-status");

  if (!form || !status) return;

  const setStatus = (message, type) => {
    status.textContent = message;
    status.dataset.state = type;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    const submitButton = form.querySelector('button[type="submit"]');
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    setStatus("送信中です。しばらくお待ちください。", "pending");
    submitButton.disabled = true;

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "送信に失敗しました。時間をおいて再度お試しください。");
      }

      form.reset();
      setStatus("送信が完了しました。担当者よりご連絡いたします。", "success");
    } catch (error) {
      setStatus(error.message || "送信に失敗しました。時間をおいて再度お試しください。", "error");
    } finally {
      submitButton.disabled = false;
    }
  });
})();
