// Timón — mejora progresiva. Todo funciona sin JavaScript salvo el armado de pedidos.
(() => {
  'use strict';

  const cuerpo = document.body;
  const tasa = Number(cuerpo.dataset.tasa || 0);
  const nf = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ------------------------------------------------------------ moneda

  let moneda = localStorage.getItem('timon.moneda') || 'USD';

  function pintarMoneda() {
    document.querySelectorAll('.money[data-usd]').forEach((el) => {
      const usd = Number(el.dataset.usd || 0);
      el.textContent = moneda === 'VES'
        ? 'Bs ' + nf.format((usd * tasa) / 10000)
        : '$' + nf.format(usd / 100);
    });
    const etiqueta = document.getElementById('moneda-actual');
    if (etiqueta) etiqueta.textContent = moneda === 'VES' ? 'Bs' : 'USD';
    cuerpo.dataset.moneda = moneda;
  }

  const btnMoneda = document.getElementById('btn-moneda');
  if (btnMoneda) {
    btnMoneda.addEventListener('click', () => {
      moneda = moneda === 'USD' ? 'VES' : 'USD';
      localStorage.setItem('timon.moneda', moneda);
      pintarMoneda();
    });
  }
  pintarMoneda();

  // ------------------------------------------------------------ toast

  const toast = document.querySelector('.toast');
  if (toast) {
    setTimeout(() => {
      toast.style.transition = 'opacity .3s, transform .3s';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      setTimeout(() => toast.remove(), 320);
    }, 4200);
  }

  // ------------------------------------------------------------ menú móvil

  const btnMenu = document.getElementById('btn-menu');
  if (btnMenu) {
    btnMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById('sidebar')?.classList.toggle('is-abierto');
    });
    document.addEventListener('click', (e) => {
      const barra = document.getElementById('sidebar');
      if (barra && barra.classList.contains('is-abierto') && !barra.contains(e.target)) {
        barra.classList.remove('is-abierto');
      }
    });
  }

  // ------------------------------------------------------------ búsqueda en tablas

  document.querySelectorAll('[data-buscar]').forEach((input) => {
    const destino = document.querySelector(input.dataset.buscar);
    if (!destino) return;
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      destino.querySelectorAll('tbody tr').forEach((fila) => {
        fila.hidden = q !== '' && !fila.textContent.toLowerCase().includes(q);
      });
    });
  });

  // ------------------------------------------------------------ confirmaciones

  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      if (!window.confirm(form.dataset.confirm)) e.preventDefault();
    });
  });

  // ------------------------------------------------------------ modal de abono

  const modal = document.getElementById('modal-abono');
  if (modal) {
    document.querySelectorAll('[data-abono]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('abono-factura').value = btn.dataset.abono;
        document.getElementById('abono-etiqueta').textContent = btn.dataset.etiqueta || '';
        document.getElementById('abono-saldo').textContent = btn.dataset.saldo || '';
        const monto = document.getElementById('abono-monto');
        if (monto) monto.value = '';
        modal.showModal();
      });
    });
    modal.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => modal.close()));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
  }

  // ------------------------------------------------------------ modal de ajuste de stock

  const modalAjuste = document.getElementById('modal-ajuste');
  if (modalAjuste) {
    document.querySelectorAll('[data-ajuste]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('ajuste-producto').value = btn.dataset.ajuste;
        document.getElementById('ajuste-nombre').textContent =
          `${btn.dataset.nombre} (${btn.dataset.unidad})`;
        document.getElementById('ajuste-stock').textContent =
          `${btn.dataset.stock} ${btn.dataset.unidad}`;
        document.getElementById('ajuste-cantidad').value = '1';
        modalAjuste.showModal();
      });
    });
    modalAjuste.querySelectorAll('[data-cerrar]').forEach((b) => b.addEventListener('click', () => modalAjuste.close()));
    modalAjuste.addEventListener('click', (e) => { if (e.target === modalAjuste) modalAjuste.close(); });
  }

  // ------------------------------------------------------------ armado de pedido

  const form = document.getElementById('form-pedido');
  if (!form) return;

  const tpl = document.getElementById('tpl-linea');
  const lineas = document.getElementById('lineas');
  const selCliente = document.getElementById('sel-cliente');
  const btnAgregar = document.getElementById('btn-agregar');
  const salida = {
    subtotal: document.getElementById('tot-subtotal'),
    bs: document.getElementById('tot-bs'),
    total: document.getElementById('tot-total'),
  };
  const usd = (c) => '$' + nf.format((c || 0) / 100);

  let precios = new Map(); // producto_id → precio_cents

  async function cargarPrecios() {
    precios = new Map();
    try {
      const r = await fetch(`/api/precios?cliente=${encodeURIComponent(selCliente.value)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!r.ok) return;
      const datos = await r.json();
      for (const p of datos.productos || []) precios.set(String(p.producto_id), p.precio_cents);
    } catch { /* sin conexión: se usa el precio de lista */ }
    lineas.querySelectorAll('tr').forEach(actualizarFila);
  }

  function precioDe(fila) {
    const sel = fila.querySelector('.sel-producto');
    return precios.get(sel.value) ?? Number(sel.selectedOptions[0]?.dataset.precio || 0);
  }

  function actualizarFila(fila) {
    const cant = Math.max(0, Math.floor(Number(fila.querySelector('.inp-cantidad').value) || 0));
    const precio = precioDe(fila);
    fila.querySelector('.celda-precio').textContent = usd(precio);
    fila.querySelector('.celda-total').textContent = usd(precio * cant);
    const stock = Number(fila.querySelector('.sel-producto').selectedOptions[0]?.dataset.stock || 0);
    const pista = fila.querySelector('.pista-stock');
    if (pista) {
      pista.textContent = `Existencia: ${stock}`;
      pista.classList.toggle('es-bajo', stock < cant);
    }
    recalcular();
  }

  function recalcular() {
    let total = 0;
    lineas.querySelectorAll('tr').forEach((fila) => {
      const cant = Math.max(0, Math.floor(Number(fila.querySelector('.inp-cantidad').value) || 0));
      total += precioDe(fila) * cant;
    });
    salida.subtotal.textContent = usd(total);
    salida.total.textContent = usd(total);
    salida.bs.textContent = 'Bs ' + nf.format((total * tasa) / 10000);
  }

  function agregarLinea() {
    const nodo = tpl.content.firstElementChild.cloneNode(true);
    nodo.querySelector('.sel-producto').addEventListener('change', () => actualizarFila(nodo));
    nodo.querySelector('.inp-cantidad').addEventListener('input', () => actualizarFila(nodo));
    nodo.querySelector('[data-quitar]').addEventListener('click', () => {
      nodo.remove();
      if (!lineas.children.length) agregarLinea();
      recalcular();
    });
    lineas.appendChild(nodo);
    actualizarFila(nodo);
  }

  btnAgregar.addEventListener('click', agregarLinea);
  selCliente.addEventListener('change', cargarPrecios);

  agregarLinea();
  cargarPrecios();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = form.querySelector('button[type="submit"]');
    const items = [...lineas.querySelectorAll('tr')].map((fila) => ({
      producto_id: Number(fila.querySelector('.sel-producto').value),
      cantidad: Math.max(1, Math.floor(Number(fila.querySelector('.inp-cantidad').value) || 1)),
    }));
    if (!items.length) { alert('Agregue al menos un producto.'); return; }

    boton.disabled = true;
    boton.textContent = 'Guardando…';
    try {
      const r = await fetch('/api/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente_id: Number(selCliente.value),
          notas: form.querySelector('input[name="notas"]').value,
          items,
        }),
      });
      const datos = await r.json();
      if (!r.ok) throw new Error(datos.error || 'No se pudo guardar el pedido');
      window.location.href = datos.url + '?ok=' + encodeURIComponent('Pedido creado como borrador');
    } catch (err) {
      alert(err.message);
      boton.disabled = false;
      boton.textContent = 'Guardar borrador';
    }
  });
})();
