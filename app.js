/* =========================================================
   SAMTECH — app.js (ATUALIZADO)
   ========================================================= */

// =========================================================
// 1. BANCO DE DADOS (DEXIE)
// =========================================================
const db = new Dexie('SamTechDB');
db.version(1).stores({
  clientes: '++id, nome, contato',
  marcas:   '++id, nome',
  modelos:  '++id, marcaId, nome',
  pecas:    '++id, nome, categoria, quantidade',
  ordens:   '++id, clienteId, status, dataEntrada, pago'
});

// =========================================================
// 2. HELPERS
// =========================================================
const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function money(v) {
  return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function todayISO() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

let toastTimer;
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => { t.hidden = true; }, 300);
  }, 2600);
}

function showLoading(show) {
  $('#loading').hidden = !show;
}

function openModal(id)  { $('#' + id).hidden = false; }
function closeModal(id) { $('#' + id).hidden = true; }

// =========================================================
// 3. CRIPTOGRAFIA SIMPLES PARA QR CODE
// =========================================================
const SECRET_KEY = 'SamTechSecretKey2024';
function gerarHash(idOS, idCliente) {
  const str = `${idOS}-${idCliente}-${SECRET_KEY}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16).substring(0, 8).toUpperCase();
}

// =========================================================
// 4. MODAL DE CONFIRMAÇÃO
// =========================================================
let confirmCallback = null;
function confirmar(msg, callback) {
  $('#modal-confirm-msg').textContent = msg;
  confirmCallback = callback;
  openModal('modal-confirm');
}

$('#btn-confirm-ok').addEventListener('click', () => {
  closeModal('modal-confirm');
  if (confirmCallback) {
    const cb = confirmCallback;
    confirmCallback = null;
    cb();
  }
});

$$('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

// =========================================================
// 5. NAVEGAÇÃO
// =========================================================
function navegar(screen) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  const target = $('#screen-' + screen);
  if (target) target.classList.add('active');
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.screen === screen));
  window.scrollTo({ top: 0, behavior: 'instant' });

  if (screen === 'home')       renderHome();
  else if (screen === 'clientes')   renderClientes();
  else if (screen === 'estoque')    renderEstoque();
  else if (screen === 'os')         renderOSList();
  else if (screen === 'relatorios') renderRelatorios();
  else if (screen === 'validar')    renderValidar();
}

$$('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => navegar(btn.dataset.screen));
});

// =========================================================
// 6. HOME
// =========================================================
async function renderHome() {
  try {
    const [totalClientes, pecas, ordens] = await Promise.all([
      db.clientes.count(),
      db.pecas.toArray(),
      db.ordens.toArray()
    ]);
    const osAbertas = ordens.filter(o => o.status !== 'Entregue' && o.status !== 'Cancelado').length;
    const totalPecas = pecas.reduce((s, p) => s + (p.quantidade || 0), 0);
    $('#home-stat-clientes').textContent = totalClientes;
    $('#home-stat-pecas').textContent = totalPecas;
    $('#home-stat-os').textContent = osAbertas;

    const baixas = pecas.filter(p => (p.quantidade || 0) <= 2);
    const alerta = $('#home-alerta-estoque');
    if (baixas.length > 0) {
      alerta.hidden = false;
      $('#home-alerta-estoque-txt').textContent = baixas.length + ' peça(s) com estoque baixo. Confira em Relatórios.';
    } else {
      alerta.hidden = true;
    }
  } catch (err) { console.error('Erro ao carregar home', err); }
}

$$('[data-action]').forEach(btn => {
  btn.addEventListener('click', () => {
    const a = btn.dataset.action;
    if (a === 'nova-os')        abrirModalOS();
    else if (a === 'novo-cliente') abrirModalCliente();
    else if (a === 'nova-peca')    abrirModalPeca();
  });
});

// =========================================================
// 7. CLIENTES
// =========================================================
async function renderClientes() {
  const clientes = await db.clientes.orderBy('nome').toArray();
  const busca = ($('#busca-clientes').value || '').toLowerCase().trim();
  const filtrados = clientes.filter(c =>
    !busca || c.nome.toLowerCase().includes(busca) || (c.contato || '').includes(busca)
  );
  const lista = $('#lista-clientes');
  if (filtrados.length === 0) {
    lista.innerHTML = '<li class="list-empty">Nenhum cliente encontrado.</li>';
    return;
  }
  lista.innerHTML = filtrados.map(c => `
    <li data-id="${c.id}">
      <div style="flex:1;min-width:0">
        <strong>${escapeHtml(c.nome)}</strong>
        <div class="muted" style="margin:2px 0 0;font-size:.8rem">${escapeHtml(c.contato || '')}</div>
      </div>
      <div style="display:flex;gap:6px">
        <button class="btn btn-secondary btn-small" data-edit="${c.id}">✏️</button>
        <button class="btn btn-danger btn-small" data-del="${c.id}">🗑️</button>
      </div>
    </li>
  `).join('');

  lista.querySelectorAll('[data-edit]').forEach(b => {
    b.addEventListener('click', () => abrirModalCliente(Number(b.dataset.edit)));
  });
  lista.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      confirmar('Excluir este cliente?', async () => {
        await db.clientes.delete(id);
        toast('Cliente excluído', 'success');
        renderClientes();
        renderHome();
      });
    });
  });
}

async function abrirModalCliente(id) {
  $('#form-cliente').reset();
  $('#cliente-id').value = '';
  $('#modal-cliente-titulo').textContent = 'Novo Cliente';
  if (id) {
    const c = await db.clientes.get(id);
    if (c) {
      $('#cliente-id').value = c.id;
      $('#cliente-nome').value = c.nome || '';
      $('#cliente-contato').value = c.contato || '';
      $('#cliente-endereco').value = c.endereco || '';
      $('#modal-cliente-titulo').textContent = 'Editar Cliente';
    }
  }
  openModal('modal-cliente');
  setTimeout(() => $('#cliente-nome').focus(), 100);
}

$('#btn-novo-cliente').addEventListener('click', () => abrirModalCliente());
$('#busca-clientes').addEventListener('input', renderClientes);

$('#form-cliente').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#cliente-id').value ? Number($('#cliente-id').value) : null;
  const data = {
    nome:     $('#cliente-nome').value.trim(),
    contato:  $('#cliente-contato').value.trim(),
    endereco: $('#cliente-endereco').value.trim()
  };
  if (!data.nome || !data.contato) return;
  if (id) {
    await db.clientes.update(id, data);
    toast('Cliente atualizado', 'success');
  } else {
    await db.clientes.add(data);
    toast('Cliente cadastrado', 'success');
  }
  closeModal('modal-cliente');
  renderClientes();
  renderHome();
});

// =========================================================
// 8. MARCAS & MODELOS
// =========================================================
async function renderMarcas() {
  const marcas = await db.marcas.orderBy('nome').toArray();
  const lista = $('#lista-marcas');
  if (marcas.length === 0) {
    lista.innerHTML = '<li class="list-empty">Nenhuma marca cadastrada.</li>';
    return;
  }
  lista.innerHTML = marcas.map(m => `
    <li data-id="${m.id}">
      <strong style="flex:1">${escapeHtml(m.nome)}</strong>
      <div style="display:flex;gap:6px">
        <button class="btn btn-secondary btn-small" data-edit="${m.id}">✏️</button>
        <button class="btn btn-danger btn-small" data-del="${m.id}">🗑️</button>
      </div>
    </li>
  `).join('');

  lista.querySelectorAll('[data-edit]').forEach(b => {
    b.addEventListener('click', () => abrirModalMarca(Number(b.dataset.edit)));
  });
  lista.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      confirmar('Excluir esta marca?', async () => {
        await db.marcas.delete(id);
        toast('Marca excluída', 'success');
        renderMarcas();
      });
    });
  });
}

async function abrirModalMarca(id) {
  $('#form-marca').reset();
  $('#marca-id').value = '';
  $('#modal-marca-titulo').textContent = 'Nova Marca';
  if (id) {
    const m = await db.marcas.get(id);
    if (m) {
      $('#marca-id').value = m.id;
      $('#marca-nome').value = m.nome || '';
      $('#modal-marca-titulo').textContent = 'Editar Marca';
    }
  }
  openModal('modal-marca');
  setTimeout(() => $('#marca-nome').focus(), 100);
}

$('#btn-nova-marca').addEventListener('click', () => abrirModalMarca());

$('#form-marca').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#marca-id').value ? Number($('#marca-id').value) : null;
  const nome = $('#marca-nome').value.trim();
  if (!nome) return;
  if (id) {
    await db.marcas.update(id, { nome });
    toast('Marca atualizada', 'success');
  } else {
    await db.marcas.add({ nome });
    toast('Marca cadastrada', 'success');
  }
  closeModal('modal-marca');
  renderMarcas();
});

async function renderModelos() {
  const [modelos, marcas] = await Promise.all([db.modelos.toArray(), db.marcas.toArray()]);
  const marcaMap = Object.fromEntries(marcas.map(m => [m.id, m.nome]));
  const lista = $('#lista-modelos');
  if (modelos.length === 0) {
    lista.innerHTML = '<li class="list-empty">Nenhum modelo cadastrado.</li>';
    return;
  }
  modelos.sort((a, b) => (marcaMap[a.marcaId] || '').localeCompare(marcaMap[b.marcaId] || '') || a.nome.localeCompare(b.nome));
  lista.innerHTML = modelos.map(m => `
    <li data-id="${m.id}">
      <div style="flex:1;min-width:0">
        <strong>${escapeHtml(m.nome)}</strong>
        <div class="muted" style="margin:2px 0 0;font-size:.8rem">${escapeHtml(marcaMap[m.marcaId] || '—')}</div>
      </div>
      <div style="display:flex;gap:6px">
        <button class="btn btn-secondary btn-small" data-edit="${m.id}">✏️</button>
        <button class="btn btn-danger btn-small" data-del="${m.id}">🗑️</button>
      </div>
    </li>
  `).join('');

  lista.querySelectorAll('[data-edit]').forEach(b => {
    b.addEventListener('click', () => abrirModalModelo(Number(b.dataset.edit)));
  });
  lista.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      confirmar('Excluir este modelo?', async () => {
        await db.modelos.delete(id);
        toast('Modelo excluído', 'success');
        renderModelos();
      });
    });
  });
}

async function abrirModalModelo(id) {
  $('#form-modelo').reset();
  $('#modelo-id').value = '';
  $('#modal-modelo-titulo').textContent = 'Novo Modelo';
  const marcas = await db.marcas.orderBy('nome').toArray();
  const sel = $('#modelo-marca');
  sel.innerHTML = '<option value="">— Selecione —</option>' + marcas.map(m => `<option value="${m.id}">${escapeHtml(m.nome)}</option>`).join('');
  if (id) {
    const m = await db.modelos.get(id);
    if (m) {
      $('#modelo-id').value = m.id;
      $('#modelo-marca').value = m.marcaId;
      $('#modelo-nome').value = m.nome || '';
      $('#modal-modelo-titulo').textContent = 'Editar Modelo';
    }
  }
  openModal('modal-modelo');
  setTimeout(() => $('#modelo-nome').focus(), 100);
}

$('#btn-novo-modelo').addEventListener('click', () => abrirModalModelo());

$('#form-modelo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#modelo-id').value ? Number($('#modelo-id').value) : null;
  const marcaId = Number($('#modelo-marca').value);
  const nome = $('#modelo-nome').value.trim();
  if (!marcaId || !nome) { toast('Informe marca e nome', 'error'); return; }
  if (id) {
    await db.modelos.update(id, { marcaId, nome });
    toast('Modelo atualizado', 'success');
  } else {
    await db.modelos.add({ marcaId, nome });
    toast('Modelo cadastrado', 'success');
  }
  closeModal('modal-modelo');
  renderModelos();
});

// =========================================================
// 9. PEÇAS
// =========================================================
async function renderPecas() {
  const pecas = await db.pecas.toArray();
  const busca = ($('#busca-pecas').value || '').toLowerCase().trim();
  const filtradas = pecas.filter(p => !busca || p.nome.toLowerCase().includes(busca) || (p.categoria || '').toLowerCase().includes(busca));
  filtradas.sort((a, b) => a.nome.localeCompare(b.nome));
  const lista = $('#lista-pecas');
  if (filtradas.length === 0) { lista.innerHTML = '<li class="list-empty">Nenhuma peça encontrada.</li>'; return; }
  lista.innerHTML = filtradas.map(p => {
    const low = (p.quantidade || 0) <= 2;
    return `
    <li data-id="${p.id}">
      <div style="flex:1;min-width:0">
        <strong>${escapeHtml(p.nome)}</strong>
        <div class="muted" style="margin:2px 0 0;font-size:.8rem">
          ${escapeHtml(p.categoria || '')} • Estoque:
          <span style="color:${low ? 'var(--warning)' : 'var(--text)'};font-weight:700">${p.quantidade || 0}</span>
          ${low ? ' ⚠️' : ''} • ${money(p.precoVenda)}
        </div>
      </div>
      <div style="display:flex;gap:6px">
        <button class="btn btn-secondary btn-small" data-edit="${p.id}">✏️</button>
        <button class="btn btn-danger btn-small" data-del="${p.id}">🗑️</button>
      </div>
    </li>`;
  }).join('');

  lista.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => abrirModalPeca(Number(b.dataset.edit))));
  lista.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      confirmar('Excluir esta peça?', async () => {
        await db.pecas.delete(id);
        toast('Peça excluída', 'success');
        renderPecas();
        renderHome();
      });
    });
  });
}

async function renderEstoque() { renderPecas(); renderMarcas(); renderModelos(); }
$('#busca-pecas').addEventListener('input', renderPecas);

$$('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const parent = tab.closest('.tabs');
    parent.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const screen = tab.closest('.screen');
    screen.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    const target = $('#tab-' + tab.dataset.tab);
    if (target) target.classList.add('active');
  });
});

async function abrirModalPeca(id) {
  $('#form-peca').reset();
  $('#peca-id').value = '';
  $('#modal-peca-titulo').textContent = 'Nova Peça';
  $('#peca-quantidade').value = '0';
  $('#peca-preco-custo').value = '0.00';
  $('#peca-preco-venda').value = '0.00';
  const [marcas, modelos] = await Promise.all([db.marcas.orderBy('nome').toArray(), db.modelos.toArray()]);
  const marcaMap = Object.fromEntries(marcas.map(m => [m.id, m.nome]));
  let selecionados = [];
  if (id) {
    const p = await db.pecas.get(id);
    if (p) {
      $('#peca-id').value = p.id;
      $('#peca-nome').value = p.nome || '';
      $('#peca-categoria').value = p.categoria || 'Tela';
      $('#peca-quantidade').value = p.quantidade || 0;
      $('#peca-preco-custo').value = p.precoCusto || 0;
      $('#peca-preco-venda').value = p.precoVenda || 0;
      selecionados = p.modelosIds || [];
      $('#modal-peca-titulo').textContent = 'Editar Peça';
    }
  }
  const list = $('#peca-modelos-list');
  if (modelos.length === 0) {
    list.innerHTML = '<div class="muted" style="padding:6px">Cadastre marcas e modelos primeiro.</div>';
  } else {
    modelos.sort((a, b) => (marcaMap[a.marcaId] || '').localeCompare(marcaMap[b.marcaId] || '') || a.nome.localeCompare(b.nome));
    list.innerHTML = modelos.map(m => `<label><input type="checkbox" value="${m.id}" ${selecionados.includes(m.id) ? 'checked' : ''}> ${escapeHtml((marcaMap[m.marcaId] || '') + ' ' + m.nome)}</label>`).join('');
  }
  openModal('modal-peca');
  setTimeout(() => $('#peca-nome').focus(), 100);
}

$('#btn-nova-peca').addEventListener('click', () => abrirModalPeca());

$('#form-peca').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('#peca-id').value ? Number($('#peca-id').value) : null;
  const modelosIds = Array.from($('#peca-modelos-list').querySelectorAll('input:checked')).map(inp => Number(inp.value));
  const data = {
    nome: $('#peca-nome').value.trim(),
    categoria: $('#peca-categoria').value,
    quantidade: Number($('#peca-quantidade').value) || 0,
    precoCusto: Number($('#peca-preco-custo').value) || 0,
    precoVenda: Number($('#peca-preco-venda').value) || 0,
    modelosIds
  };
  if (!data.nome) { toast('Informe o nome da peça', 'error'); return; }
  if (id) {
    await db.pecas.update(id, data);
    toast('Peça atualizada', 'success');
  } else {
    await db.pecas.add(data);
    toast('Peça cadastrada', 'success');
  }
  closeModal('modal-peca');
  renderPecas();
  renderHome();
});

// =========================================================
// 10. ORDENS DE SERVIÇO
// =========================================================
let osItens = [];
let osEditando = null;

async function renderOSList() {
  const [ordens, clientes] = await Promise.all([db.ordens.toArray(), db.clientes.toArray()]);
  const clienteMap = Object.fromEntries(clientes.map(c => [c.id, c.nome]));
  ordens.sort((a, b) => (b.dataEntrada || '').localeCompare(a.dataEntrada || '') || b.id - a.id);
  const lista = $('#lista-os');
  if (ordens.length === 0) { lista.innerHTML = '<li class="list-empty">Nenhuma OS cadastrada.</li>'; return; }
  lista.innerHTML = ordens.map(o => `
    <li data-id="${o.id}">
      <div style="flex:1;min-width:0">
        <strong>OS #${o.id} — ${escapeHtml(clienteMap[o.clienteId] || 'Cliente')}</strong>
        <div class="muted" style="margin:2px 0 0;font-size:.8rem">
          ${escapeHtml(o.status || '')} • ${formatDate(o.dataEntrada)} • ${money(o.total)}
          ${o.pago ? ' • <span style="color:var(--success)">Pago</span>' : ''}
        </div>
      </div>
      <div style="display:flex;gap:6px">
        <button class="btn btn-secondary btn-small" data-edit="${o.id}">✏️</button>
        <button class="btn btn-danger btn-small" data-del="${o.id}">🗑️</button>
      </div>
    </li>
  `).join('');

  lista.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => abrirModalOS(Number(b.dataset.edit))));
  lista.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.del);
      confirmar('Excluir esta OS? O estoque NÃO será devolvido automaticamente.', async () => {
        await db.ordens.delete(id);
        toast('OS excluída', 'success');
        renderOSList();
        renderHome();
      });
    });
  });
}

$('#btn-nova-os').addEventListener('click', () => abrirModalOS());

async function abrirModalOS(id) {
  $('#form-os').reset();
  $('#os-id').value = '';
  $('#os-editando-id').value = '';
  $('#modal-os-titulo').textContent = 'Nova Ordem de Serviço';
  osItens = [];
  osEditando = null;

  // Popular Selects de Marcas no Filtro
  const marcas = await db.marcas.orderBy('nome').toArray();
  $('#os-marca-filtro').innerHTML = '<option value="">— Todas —</option>' + marcas.map(m => `<option value="${m.id}">${escapeHtml(m.nome)}</option>`).join('');
  $('#os-modelo-filtro').innerHTML = '<option value="">— Todos —</option>';

  // Popular Select de Peças
  await atualizarPecasSelect();

  $('#os-data-entrada').value = todayISO();
  $('#os-garantia').value = '3';
  $('#os-status').value = 'Orçamento';
  $('#os-pago').checked = false;
  $('#os-ocultar-valores').checked = false;
  $('#os-forma-pagamento').value = '';
  $('#os-desconto').value = '0.00';
  $('#os-acrescimo').value = '0.00';
  $('#os-cliente-busca').value = '';
  $('#os-cliente').value = '';
  $('#os-cliente-sugestoes').hidden = true;

  if (id) {
    const o = await db.ordens.get(id);
    if (o) {
      osEditando = o;
      $('#os-id').value = o.id;
      $('#os-editando-id').value = o.id;
      $('#modal-os-titulo').textContent = 'Editar OS #' + o.id;
      
      // Setar Cliente com busca
      const cliente = await db.clientes.get(o.clienteId);
      if (cliente) {
        $('#os-cliente').value = cliente.id;
        $('#os-cliente-busca').value = `${cliente.nome} (${cliente.contato || ''})`;
      }
      
      $('#os-defeito').value = o.defeito || '';
      $('#os-data-entrada').value = o.dataEntrada || todayISO();
      $('#os-garantia').value = o.garantia != null ? o.garantia : 3;
      $('#os-status').value = o.status || 'Orçamento';
      $('#os-desconto').value = o.desconto || 0;
      $('#os-acrescimo').value = o.acrescimo || 0;
      $('#os-pago').checked = !!o.pago;
      $('#os-ocultar-valores').checked = !!o.ocultarValores;
      $('#os-forma-pagamento').value = o.formaPagamento || '';
      
      osItens = (o.itens || []).map(i => ({ ...i }));
      renderItensOS();
      await atualizarPecasSelect(o.marcaId, o.modeloId);
    }
  } else {
    renderItensOS();
  }

  atualizarTotalOS();
  openModal('modal-os');
}

// Busca de Clientes
const sugestoesCliente = $('#os-cliente-sugestoes');
const inputBuscaCliente = $('#os-cliente-busca');

inputBuscaCliente.addEventListener('input', async (e) => {
  const termo = e.target.value.toLowerCase().trim();
  if (termo.length < 2) { sugestoesCliente.hidden = true; return; }
  
  const clientes = await db.clientes.toArray();
  const filtrados = clientes.filter(c => c.nome.toLowerCase().includes(termo) || (c.contato || '').includes(termo)).slice(0, 10);
  
  if (filtrados.length === 0) {
    sugestoesCliente.innerHTML = '<li style="color:var(--text-muted);cursor:default">Nenhum cliente encontrado.</li>';
    sugestoesCliente.hidden = false;
    return;
  }
  
  sugestoesCliente.innerHTML = filtrados.map(c => `<li data-id="${c.id}" data-nome="${escapeHtml(c.nome)}" data-contato="${escapeHtml(c.contato || '')}"><strong>${escapeHtml(c.nome)}</strong> <span class="muted" style="margin-left:5px">${escapeHtml(c.contato || '')}</span></li>`).join('');
  sugestoesCliente.hidden = false;
});

sugestoesCliente.addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li || !li.dataset.id) return;
  $('#os-cliente').value = li.dataset.id;
  inputBuscaCliente.value = `${li.dataset.nome} (${li.dataset.contato})`;
  sugestoesCliente.hidden = true;
});

document.addEventListener('click', (e) => {
  if (!inputBuscaCliente.contains(e.target) && !sugestoesCliente.contains(e.target)) {
    sugestoesCliente.hidden = true;
  }
});

// Filtros de Marca/Modelo na OS
$('#os-marca-filtro').addEventListener('change', async () => {
  const marcaId = Number($('#os-marca-filtro').value);
  const selModelo = $('#os-modelo-filtro');
  if (!marcaId) {
    selModelo.innerHTML = '<option value="">— Todos —</option>';
  } else {
    const modelos = await db.modelos.where('marcaId').equals(marcaId).toArray();
    selModelo.innerHTML = '<option value="">— Todos —</option>' + modelos.map(m => `<option value="${m.id}">${escapeHtml(m.nome)}</option>`).join('');
  }
  await atualizarPecasSelect();
});

$('#os-modelo-filtro').addEventListener('change', atualizarPecasSelect);

async function atualizarPecasSelect(marcaId = null, modeloId = null) {
  if (!marcaId) marcaId = Number($('#os-marca-filtro').value);
  if (!modeloId) modeloId = Number($('#os-modelo-filtro').value);
  
  let pecas = await db.pecas.orderBy('nome').toArray();
  
  if (modeloId) {
    pecas = pecas.filter(p => p.modelosIds && p.modelosIds.includes(modeloId));
  } else if (marcaId) {
    // Se só a marca foi selecionada, busca modelos da marca para filtrar as peças
    const modelos = await db.modelos.where('marcaId').equals(marcaId).toArray();
    const idsModelos = modelos.map(m => m.id);
    pecas = pecas.filter(p => p.modelosIds && p.modelosIds.some(id => idsModelos.includes(id)));
  }
  
  const sel = $('#os-select-peca');
  if (pecas.length === 0) {
    sel.innerHTML = '<option value="">— Nenhuma peça compatível —</option>';
    return;
  }
  sel.innerHTML = '<option value="">— Selecione uma peça —</option>' + pecas.map(p => `<option value="${p.id}">${escapeHtml(p.nome)} (Est: ${p.quantidade || 0}) — ${money(p.precoVenda)}</option>`).join('');
}

// Adicionar Mão de Obra
$('#btn-add-mao-obra').addEventListener('click', () => {
  const valor = Number($('#os-mao-obra').value);
  if (!valor || valor <= 0) { toast('Informe o valor da mão de obra', 'error'); return; }
  osItens.push({ tipo: 'mao-obra', descricao: 'Mão de Obra', valor });
  $('#os-mao-obra').value = '';
  renderItensOS();
  atualizarTotalOS();
});

// Adicionar Peça
$('#btn-add-peca').addEventListener('click', async () => {
  const pecaId = Number($('#os-select-peca').value);
  if (!pecaId) { toast('Selecione uma peça', 'error'); return; }
  const peca = await db.pecas.get(pecaId);
  if (!peca) return;
  if ((peca.quantidade || 0) <= 0) toast('Sem estoque! Item adicionado sem baixa.', 'error');
  osItens.push({ tipo: 'peca', pecaId: peca.id, nome: peca.nome, valor: peca.precoVenda || 0, quantidade: 1 });
  $('#os-select-peca').value = '';
  renderItensOS();
  atualizarTotalOS();
});

function renderItensOS() {
  const ul = $('#os-lista-itens');
  if (osItens.length === 0) { ul.innerHTML = '<li class="list-empty">Nenhum item adicionado.</li>'; return; }
  ul.innerHTML = osItens.map((it, idx) => `
    <li>
      <div style="flex:1;min-width:0">
        <strong>${escapeHtml(it.descricao || it.nome)}</strong>
        <span class="muted" style="margin-left:6px;font-size:.75rem">${it.tipo === 'peca' ? 'Peça' : 'Mão de Obra'}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-weight:700">${money((it.valor || 0) * (it.quantidade || 1))}</span>
        <button type="button" class="btn btn-danger btn-small" data-rm="${idx}">✕</button>
      </div>
    </li>
  `).join('');

  ul.querySelectorAll('[data-rm]').forEach(b => {
    b.addEventListener('click', () => {
      osItens.splice(Number(b.dataset.rm), 1);
      renderItensOS();
      atualizarTotalOS();
    });
  });
}

function calcularSubtotal() { return osItens.reduce((s, it) => s + (it.valor || 0) * (it.quantidade || 1), 0); }

function atualizarTotalOS() {
  const subtotal = calcularSubtotal();
  const desconto = Number($('#os-desconto').value) || 0;
  const acrescimo = Number($('#os-acrescimo').value) || 0;
  const total = Math.max(0, subtotal - desconto + acrescimo);
  $('#os-total').textContent = money(total);
}

$('#os-desconto').addEventListener('input', atualizarTotalOS);
$('#os-acrescimo').addEventListener('input', atualizarTotalOS);

// Salvar OS
$('#form-os').addEventListener('submit', async (e) => {
  e.preventDefault();
  const clienteId = Number($('#os-cliente').value);
  const defeito = $('#os-defeito').value.trim();
  const dataEntrada = $('#os-data-entrada').value;
  
  if (!clienteId || !defeito || !dataEntrada) {
    toast('Preencha cliente, defeito e data', 'error');
    return;
  }

  const garantia = Number($('#os-garantia').value) || 0;
  const status = $('#os-status').value;
  const desconto = Number($('#os-desconto').value) || 0;
  const acrescimo = Number($('#os-acrescimo').value) || 0;
  const subtotal = calcularSubtotal();
  const total = Math.max(0, subtotal - desconto + acrescimo);
  const pago = $('#os-pago').checked;
  const ocultarValores = $('#os-ocultar-valores').checked;
  const formaPagamento = $('#os-forma-pagamento').value;

  // Pega o primeiro item para Marca/Modelo (compatibilidade antiga)
  const pecaItem = osItens.find(i => i.tipo === 'peca');
  let marcaId = 0, modeloId = 0;
  if (pecaItem) {
    const p = await db.pecas.get(pecaItem.pecaId);
    if (p && p.modelosIds && p.modelosIds.length > 0) {
      modeloId = p.modelosIds[0];
      const m = await db.modelos.get(modeloId);
      if (m) marcaId = m.marcaId;
    }
  }

  const osData = {
    clienteId, marcaId, modeloId, defeito, dataEntrada, garantia, status,
    desconto, acrescimo, subtotal, total, pago, ocultarValores, formaPagamento,
    itens: osItens.map(it => ({ ...it })),
    atualizadoEm: new Date().toISOString()
  };

  showLoading(true);
  try {
    const id = $('#os-id').value ? Number($('#os-id').value) : null;
    
    if (id && osEditando && Array.isArray(osEditando.itens)) {
      for (const it of osEditando.itens) {
        if (it.tipo === 'peca' && it.pecaId) {
          const peca = await db.pecas.get(it.pecaId);
          if (peca) await db.pecas.update(it.pecaId, { quantidade: (peca.quantidade || 0) + (it.quantidade || 1) });
        }
      }
    }

    for (const it of osItens) {
      if (it.tipo === 'peca' && it.pecaId) {
        const peca = await db.pecas.get(it.pecaId);
        if (peca && (peca.quantidade || 0) > 0) {
          const baixa = Math.min(it.quantidade || 1, peca.quantidade || 0);
          await db.pecas.update(it.pecaId, { quantidade: (peca.quantidade || 0) - baixa });
        }
      }
    }

    if (id) {
      osData.hashValidacao = gerarHash(id, clienteId); // Salva hash se editou
      await db.ordens.update(id, osData);
      toast('OS atualizada', 'success');
    } else {
      osData.criadoEm = new Date().toISOString();
      const newId = await db.ordens.add(osData);
      osData.hashValidacao = gerarHash(newId, clienteId);
      await db.ordens.update(newId, { hashValidacao: osData.hashValidacao });
      toast('OS cadastrada', 'success');
    }
    closeModal('modal-os');
    renderOSList();
    renderHome();
  } catch (err) { console.error(err); toast('Erro ao salvar OS', 'error'); } finally { showLoading(false); }
});

// =========================================================
// 11. GERAR PDF (COM QR CODE E OPÇÃO DE OCULTAR VALORES)
// =========================================================
$('#btn-gerar-pdf').addEventListener('click', async () => {
  try {
    if (!window.jspdf || !window.jspdf.jsPDF) { toast('Biblioteca PDF não carregada', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = 210, pageH = 297;
    let y = 15;

    const clienteId = Number($('#os-cliente').value);
    const [cliente] = await Promise.all([clienteId ? db.clientes.get(clienteId) : null]);
    const defeito = $('#os-defeito').value.trim();
    const dataEntrada = $('#os-data-entrada').value;
    const garantia = Number($('#os-garantia').value) || 0;
    const status = $('#os-status').value;
    const desconto = Number($('#os-desconto').value) || 0;
    const acrescimo = Number($('#os-acrescimo').value) || 0;
    const subtotal = calcularSubtotal();
    const total = Math.max(0, subtotal - desconto + acrescimo);
    const pago = $('#os-pago').checked;
    const ocultarValores = $('#os-ocultar-valores').checked;
    const formaPagamento = $('#os-forma-pagamento').value;
    const osId = $('#os-id').value ? Number($('#os-id').value) : 'NOVO';
    const hashValidacao = osId !== 'NOVO' ? gerarHash(osId, clienteId) : 'PENDENTE';

    // Header
    doc.setFillColor(0, 119, 182); doc.rect(0, 0, pageW, 22, 'F');
    doc.setFillColor(0, 180, 216); doc.circle(18, 11, 6, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text('S', 18, 13, { align: 'center' });
    doc.setFontSize(16); doc.text('SamTech', 30, 12);
    doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text('Assistência Técnica — Ordem de Serviço', 30, 17);

    y = 30; doc.setTextColor(0, 0, 0); doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('ORDEM DE SERVIÇO', pageW / 2, y, { align: 'center' });
    y += 6; doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text(`Data: ${formatDate(dataEntrada)}  |  Status: ${status}  |  Garantia: ${garantia} meses`, pageW / 2, y, { align: 'center' });
    y += 8; doc.setDrawColor(0, 119, 182); doc.setLineWidth(0.5); doc.line(15, y, 195, y); y += 5;

    // Cliente e Aparelho
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Cliente', 15, y); y += 5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Nome: ' + (cliente?.nome || '—'), 15, y); y += 5;
    doc.text('Contato: ' + (cliente?.contato || '—'), 15, y); y += 5;
    
    const defeitoLines = doc.splitTextToSize('Defeito relatado: ' + (defeito || '—'), 180);
    doc.text(defeitoLines, 15, y); y += defeitoLines.length * 4.5 + 3;

    // Itens
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Itens', 15, y); y += 5;
    doc.setFillColor(240, 244, 248); doc.rect(15, y - 3.5, 180, 6, 'F');
    doc.setFontSize(9); doc.text('Descrição', 17, y);
    if (!ocultarValores) { doc.text('Qtd', 150, y, { align: 'right' }); doc.text('Valor', 190, y, { align: 'right' }); }
    y += 4; doc.setFont('helvetica', 'normal');

    if (osItens.length === 0) { doc.text('Nenhum item', 17, y); y += 5; } 
    else {
      osItens.forEach(it => {
        const desc = it.descricao || it.nome || '';
        const qtd = it.quantidade || 1;
        const val = (it.valor || 0) * qtd;
        const lines = doc.splitTextToSize(desc, ocultarValores ? 160 : 125);
        doc.text(lines, 17, y);
        if (!ocultarValores) {
          doc.text(String(qtd), 150, y, { align: 'right' });
          doc.text('R$ ' + val.toFixed(2).replace('.', ','), 190, y, { align: 'right' });
        }
        y += Math.max(lines.length * 4.5, 4.5);
      });
    }

    y += 3; doc.setDrawColor(200, 200, 200); doc.line(15, y, 195, y); y += 5;
    
    if (!ocultarValores) {
      doc.setFontSize(9); doc.text('Subtotal:', 140, y); doc.text('R$ ' + subtotal.toFixed(2).replace('.', ','), 190, y, { align: 'right' }); y += 5;
      doc.text('Desconto:', 140, y); doc.text('- R$ ' + desconto.toFixed(2).replace('.', ','), 190, y, { align: 'right' }); y += 5;
      doc.text('Acréscimo:', 140, y); doc.text('+ R$ ' + acrescimo.toFixed(2).replace('.', ','), 190, y, { align: 'right' }); y += 6;
    }

    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(0, 119, 182);
    doc.text('TOTAL:', 140, y); doc.text('R$ ' + total.toFixed(2).replace('.', ','), 190, y, { align: 'right' });
    doc.setTextColor(0, 0, 0); y += 5; doc.setFontSize(9); doc.setFont('helvetica', 'normal');
    doc.text('Pagamento: ' + (pago ? 'PAGO' : 'PENDENTE') + (formaPagamento ? ' — ' + formaPagamento : ''), 15, y);

    // QR Code de Validação
    if (osId !== 'NOVO') {
      const qrContainer = document.createElement('div');
      new QRCode(qrContainer, {
        text: JSON.stringify({ os: osId, cliente: clienteId, hash: hashValidacao }),
        width: 100, height: 100, colorDark: "#000000", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H
      });
      const qrImg = qrContainer.querySelector('img').src;
      doc.addImage(qrImg, 'PNG', 160, y - 5, 30, 30);
      doc.setFontSize(7); doc.text('Validar Garantia', 175, y + 28, { align: 'center' });
    }

    // Rodapé
    const footerY = pageH - 22; doc.setDrawColor(0, 180, 216); doc.setLineWidth(0.5); doc.line(15, footerY - 2, 195, footerY - 2);
    doc.setFontSize(7.5); doc.setTextColor(80, 80, 80); doc.setFont('helvetica', 'italic');
    const garantiaTxt = 'Oferecemos 3 meses por serviços sem cobrir danos a tela e aparelhos abertos por terceiros.';
    doc.text(doc.splitTextToSize(garantiaTxt, 180), 15, footerY + 2);
    doc.setFontSize(7);
    doc.text('"O meu Deus suprirá todas as vossas necessidades segundo as suas riquezas em glória, em Cristo Jesus." — Filipenses 4:19', pageW / 2, pageH - 6, { align: 'center' });

    doc.save(`SamTech_OS_${osId}_${Date.now()}.pdf`);
    toast('PDF gerado com sucesso', 'success');
  } catch (err) { console.error(err); toast('Erro ao gerar PDF', 'error'); }
});

// =========================================================
// 12. VALIDAR GARANTIA (QR CODE)
// =========================================================
let html5QrCode = null;

function renderValidar() {
  $('#resultado-validacao').hidden = true;
  if (html5QrCode) { html5QrCode.clear(); html5QrCode = null; }
  $('#reader').innerHTML = '';
}

$('#btn-iniciar-leitura').addEventListener('click', async () => {
  try {
    if (html5QrCode) return;
    html5QrCode = new Html5Qrcode("reader");
    const config = { fps: 10, qrbox: { width: 250, height: 250 } };
    
    await html5QrCode.start({ facingMode: "environment" }, config, async (decodedText) => {
      // Sucesso na leitura
      await html5QrCode.stop();
      html5QrCode = null;
      
      try {
        const data = JSON.parse(decodedText);
        const os = await db.ordens.get(data.os);
        
        if (!os) {
          exibirResultadoValidacao(false, 'Ordem de Serviço não encontrada no sistema.');
          return;
        }
        
        const hashEsperado = gerarHash(os.id, os.clienteId);
        if (hashEsperado === data.hash && os.clienteId === data.cliente) {
          // Validação OK
          const garantiaMeses = os.garantia || 3;
          const dataEntrada = new Date(os.dataEntrada);
          const dataVencimento = new Date(dataEntrada);
          dataVencimento.setMonth(dataVencimento.getMonth() + garantiaMeses);
          
          const hoje = new Date();
          const emGarantia = hoje <= dataVencimento;
          
          let msg = `OS #${os.id} válida!<br><br>`;
          msg += `<strong>Cliente:</strong> ${os.defeito}<br>`; // Mostrando defeito em vez do nome por privacidade
          msg += `<strong>Data Entrada:</strong> ${formatDate(os.dataEntrada)}<br>`;
          msg += `<strong>Garantia:</strong> ${garantiaMeses} meses<br>`;
          msg += `<strong>Vencimento:</strong> ${dataVencimento.toLocaleDateString('pt-BR')}<br><br>`;
          
          if (emGarantia) {
            msg += `<span style="color:var(--success);font-weight:700">✅ APARELHO EM GARANTIA</span>`;
            exibirResultadoValidacao(true, msg);
          } else {
            msg += `<span style="color:var(--danger);font-weight:700">❌ GARANTIA EXPIRADA</span>`;
            exibirResultadoValidacao(true, msg);
          }
        } else {
          exibirResultadoValidacao(false, 'Assinatura digital inválida. QR Code falsificado.');
        }
      } catch (err) {
        exibirResultadoValidacao(false, 'QR Code inválido ou corrompido.');
      }
    }, (errorMessage) => {
      // Ignora erros de leitura contínua
    });
  } catch (err) {
    console.error(err);
    toast('Erro ao acessar a câmera', 'error');
  }
});

function exibirResultadoValidacao(sucesso, mensagemHtml) {
  const div = $('#resultado-validacao');
  const content = $('#validacao-conteudo');
  div.hidden = false;
  content.innerHTML = `<p style="color: ${sucesso ? 'var(--success)' : 'var(--danger)'}; font-size: 1.1rem;">${mensagemHtml}</p>`;
}

// =========================================================
// 13. RELATÓRIOS
// =========================================================
async function renderRelatorios() {
  const [pecas, ordens] = await Promise.all([db.pecas.toArray(), db.ordens.toArray()]);

  // Estoque baixo
  const baixas = pecas.filter(p => (p.quantidade || 0) <= 2).sort((a, b) => (a.quantidade || 0) - (b.quantidade || 0));
  const lista = $('#lista-compras');
  if (baixas.length === 0) {
    lista.innerHTML = '<li class="list-empty">Nenhuma peça precisa de reposição.</li>';
  } else {
    lista.innerHTML = baixas.map(p => `<li><strong style="flex:1">${escapeHtml(p.nome)}</strong><span style="color:var(--warning);font-weight:700">${p.quantidade || 0} un.</span></li>`).join('');
  }

  // Financeiro
  const finalizadas = ordens.filter(o => o.status === 'Entregue' || o.status === 'Finalizado');
  const pagas = ordens.filter(o => o.pago && o.status !== 'Cancelado');
  const aReceber = ordens.filter(o => !o.pago && o.status !== 'Cancelado' && o.status !== 'Orçamento');
  const faturamento = pagas.reduce((s, o) => s + (o.total || 0), 0);
  const totalAReceber = aReceber.reduce((s, o) => s + (o.total || 0), 0);

  $('#rep-os-finalizadas').textContent = finalizadas.length;
  $('#rep-faturamento').textContent = money(faturamento);
  $('#rep-a-receber').textContent = money(totalAReceber);
}

// Relatório PDF
$('#btn-gerar-pdf-relatorio').addEventListener('click', async () => {
  try {
    if (!window.jspdf || !window.jspdf.jsPDF) { toast('Biblioteca PDF não carregada', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = 210;
    let y = 20;

    const [pecas, ordens] = await Promise.all([db.pecas.toArray(), db.ordens.toArray()]);
    
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text('Relatório de Desempenho', pageW / 2, y, { align: 'center' }); y += 10;
    doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, pageW / 2, y, { align: 'center' }); y += 15;

    // Financeiro
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Resumo Financeiro', 15, y); y += 8;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    
    const pagas = ordens.filter(o => o.pago && o.status !== 'Cancelado');
    const aReceber = ordens.filter(o => !o.pago && o.status !== 'Cancelado' && o.status !== 'Orçamento');
    const faturamento = pagas.reduce((s, o) => s + (o.total || 0), 0);
    const totalAReceber = aReceber.reduce((s, o) => s + (o.total || 0), 0);

    doc.text(`Total Recebido: R$ ${faturamento.toFixed(2).replace('.', ',')}`, 15, y); y += 6;
    doc.text(`Total a Receber: R$ ${totalAReceber.toFixed(2).replace('.', ',')}`, 15, y); y += 15;

    // Compras
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('Peças com Estoque Baixo', 15, y); y += 8;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    
    const baixas = pecas.filter(p => (p.quantidade || 0) <= 2);
    if (baixas.length === 0) {
      doc.text('Nenhuma peça com estoque baixo.', 15, y); y += 6;
    } else {
      baixas.forEach(p => {
        doc.text(`${p.nome} - ${p.quantidade || 0} un.`, 15, y);
        y += 6;
      });
    }

    doc.save(`SamTech_Relatorio_${Date.now()}.pdf`);
    toast('Relatório PDF gerado', 'success');
  } catch (err) { console.error(err); toast('Erro ao gerar relatório', 'error'); }
});

// =========================================================
// 14. BACKUP
// =========================================================
$('#btn-exportar-backup').addEventListener('click', async () => {
  try {
    showLoading(true);
    const data = {
      versao: 1, app: 'SamTech', exportadoEm: new Date().toISOString(),
      clientes: await db.clientes.toArray(), marcas: await db.marcas.toArray(),
      modelos: await db.modelos.toArray(), pecas: await db.pecas.toArray(), ordens: await db.ordens.toArray()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `SamTech_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    toast('Backup exportado', 'success');
  } catch (err) { console.error(err); toast('Erro ao exportar', 'error'); } finally { showLoading(false); }
});

$('#btn-importar-backup').addEventListener('click', () => $('#input-importar-backup').click());

$('#input-importar-backup').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') throw new Error('Formato inválido');

    confirmar('Importar este backup? Todos os dados atuais serão SUBSTITUÍDOS.', async () => {
      showLoading(true);
      try {
        await db.transaction('rw', db.clientes, db.marcas, db.modelos, db.pecas, db.ordens, async () => {
          await Promise.all([db.clientes.clear(), db.marcas.clear(), db.modelos.clear(), db.pecas.clear(), db.ordens.clear()]);
          if (Array.isArray(data.clientes)) await db.clientes.bulkAdd(data.clientes);
          if (Array.isArray(data.marcas))   await db.marcas.bulkAdd(data.marcas);
          if (Array.isArray(data.modelos))  await db.modelos.bulkAdd(data.modelos);
          if (Array.isArray(data.pecas))    await db.pecas.bulkAdd(data.pecas);
          if (Array.isArray(data.ordens))   await db.ordens.bulkAdd(data.ordens);
        });
        toast('Backup importado com sucesso', 'success');
        renderHome(); navegar('home');
      } catch (err) { console.error(err); toast('Erro ao importar backup', 'error'); } finally { showLoading(false); }
    });
  } catch (err) { console.error(err); toast('Arquivo inválido', 'error'); } finally { e.target.value = ''; }
});

// =========================================================
// 15. INICIALIZAÇÃO
// =========================================================
document.addEventListener('DOMContentLoaded', async () => {
  try {
    await db.open();
    console.log('[SamTech] Banco pronto');
  } catch (err) {
    console.error('Erro ao abrir banco', err);
    toast('Erro ao abrir o banco de dados', 'error');
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('[SamTech] SW registrado', reg.scope))
      .catch(err => console.warn('[SamTech] SW falhou', err));
  }

  navegar('home');
  renderHome();
});
