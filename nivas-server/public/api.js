// Sends the website enquiry to the server.
f.onsubmit = async e => {
  e.preventDefault();
  const out = document.querySelector('#out');
  try {
    const r = await fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: f.n.value, phone: f.p.value, branch: f.b.value, date: f.d.value }) });
    if (!r.ok) throw new Error((await r.json()).error);
    out.textContent = 'Thank you. Your enquiry has been sent.'; f.reset();
  } catch (err) { out.textContent = 'Not sent. Please call the hostel. (' + err.message + ')'; }
};
