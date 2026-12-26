import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownToLine, ArrowLeftRight, Boxes, CircleAlert, LayoutDashboard,
  LogOut, Package, Pencil, Plus, Search, ShieldCheck, Trash2, TriangleAlert, X,
} from 'lucide-react'
import './styles.css'

const productsUrl = '/api/products/'
const number = new Intl.NumberFormat()
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

function isLow(product) {
  return product.quantity <= product.reorder_level
}

async function api(url, options = {}) {
  const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.split('=')[1]
  const response = await fetch(url, { ...options, headers: { 'X-CSRFToken': csrf ?? '' } })
  if (response.status === 204) return null

  const result = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : {}
  if (!response.ok) {
    const details = Object.values(result.errors ?? {}).flat().join(' ')
    throw new Error(details || result.error || `Request failed (${response.status}).`)
  }
  return result
}

function Brand() {
  return (
    <div className="flex items-center gap-3 font-semibold tracking-tight">
      <div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-emerald-950">
        <Boxes size={23} aria-hidden="true" />
      </div>
      <span>Cloud Inventory</span>
    </div>
  )
}

function Notice({ children }) {
  if (!children) return null
  return <p role="alert" className="notice"><CircleAlert size={17} className="shrink-0" />{children}</p>
}

function Login({ onLogin }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const { user } = await api('/api/session/', { method: 'POST', body: new FormData(event.currentTarget) })
      onLogin(user)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="grid min-h-screen md:grid-cols-[minmax(300px,0.9fr)_1.1fr]">
      <aside className="flex flex-col justify-between gap-8 bg-[#112922] px-8 py-8 text-white md:px-14 md:py-12">
        <Brand />
        <div className="hidden max-w-md md:block">
          <Boxes size={72} strokeWidth={1.1} className="mb-8 text-emerald-400" />
          <p className="text-4xl font-semibold leading-tight tracking-tight">Stock levels, adjustments, and reorder alerts in one place.</p>
        </div>
        <div className="hidden md:block" />
      </aside>
      <div className="flex items-center justify-center p-6 py-14">
        <form onSubmit={submit} className="w-full max-w-md space-y-5">
          <div className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
            <p className="mt-2 text-sm text-slate-600">Enter your Django account details to open inventory.</p>
          </div>
          <Notice>{error}</Notice>
          <label className="field">Username<input name="username" autoComplete="username" required /></label>
          <label className="field">Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button primary w-full" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </main>
  )
}

function Metric({ icon: Icon, label, value, tone }) {
  return (
    <div className="panel flex items-center gap-4 p-5 sm:p-6">
      <div className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={21} aria-hidden="true" /></div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      </div>
    </div>
  )
}

function ProductDialog({ action, product, close, onSaved }) {
  const dialog = useRef(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const title = { add: 'Add product', edit: 'Edit product', adjust: 'Adjust stock', delete: 'Delete product' }[action]

  useEffect(() => {
    dialog.current.showModal()
  }, [])

  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    const productUrl = product ? `${productsUrl}${product.id}/` : productsUrl
    try {
      await api(action === 'adjust' ? `${productUrl}adjust/` : productUrl, {
        method: action === 'delete' ? 'DELETE' : 'POST',
        body: action === 'delete' ? undefined : new FormData(event.currentTarget),
      })
      onSaved()
    } catch (failure) {
      setError(failure.message)
      setPending(false)
    }
  }

  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!pending) close() }} aria-labelledby="dialog-title">
      <form onSubmit={submit} className="space-y-5 p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id="dialog-title" className="text-xl font-bold tracking-tight">{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" disabled={pending} onClick={close}><X size={20} /></button>
        </div>
        <Notice>{error}</Notice>
        {(action === 'add' || action === 'edit') && (
          <>
            <label className="field">Product name<input name="name" defaultValue={product?.name} maxLength={200} required /></label>
            <label className="field">SKU<input name="sku" defaultValue={product?.sku} maxLength={64} required /></label>
            <label className="field">Reorder level<input name="reorder_level" type="number" min="0" max="2147483647" defaultValue={product?.reorder_level ?? 0} required /></label>
            <label className="field">Image <span className="font-normal text-slate-500">Optional, up to 5 MB</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
            {product?.image && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="image-clear" /> Remove current image</label>}
          </>
        )}
        {action === 'adjust' && (
          <>
            <p className="text-sm text-slate-600">{product.name} has <strong>{number.format(product.quantity)}</strong> units in stock.</p>
            <label className="field">Quantity change<input name="delta" type="number" step="1" placeholder="e.g. 12 or -3" required /></label>
            <p className="text-sm text-slate-600">Enter a positive number to add stock or a negative number to remove it.</p>
          </>
        )}
        {action === 'delete' && <p className="text-sm text-slate-600">Delete <strong>{product.name}</strong> and its stock movement history? This action is permanent.</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="button secondary" disabled={pending} onClick={close}>Cancel</button>
          <button className={`button ${action === 'delete' ? 'danger' : 'primary'}`} disabled={pending}>
            {pending ? 'Saving…' : action === 'delete' ? 'Delete' : action === 'adjust' ? 'Apply adjustment' : 'Save product'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function ProductRow({ product, permissions, open }) {
  const low = isLow(product)

  return (
    <tr>
      <td>
        <div className="flex items-center gap-3">
          {product.image
            ? <img src={product.image} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
            : <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#edf3ee] text-[#4e6e60]"><Package size={18} aria-hidden="true" /></span>}
          <span className="min-w-36 font-semibold text-slate-900">{product.name}</span>
        </div>
      </td>
      <td className="font-mono text-xs whitespace-nowrap">{product.sku}</td>
      <td className="font-semibold tabular-nums text-slate-900">{number.format(product.quantity)}</td>
      <td className="tabular-nums">{number.format(product.reorder_level)}</td>
      <td>
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${low ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
          <span className={`size-1.5 rounded-full ${low ? 'bg-amber-600' : 'bg-emerald-600'}`} />
          {low ? 'Low stock' : 'In stock'}
        </span>
      </td>
      <td className="whitespace-nowrap">{date.format(new Date(product.updated_at))}</td>
      {(permissions.adjust || permissions.edit || permissions.delete) && (
        <td><div className="flex justify-end gap-1">
          {permissions.adjust && <button className="icon-button" title="Adjust stock" aria-label={`Adjust stock for ${product.name}`} onClick={() => open('adjust', product)}><ArrowLeftRight size={17} /></button>}
          {permissions.edit && <button className="icon-button" title="Edit product" aria-label={`Edit ${product.name}`} onClick={() => open('edit', product)}><Pencil size={16} /></button>}
          {permissions.delete && <button className="icon-button hover:text-red-700" title="Delete product" aria-label={`Delete ${product.name}`} onClick={() => open('delete', product)}><Trash2 size={16} /></button>}
        </div></td>
      )}
    </tr>
  )
}

function Inventory({ user, onLogout }) {
  const [products, setProducts] = useState(null)
  const [search, setSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [editor, setEditor] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const { permissions } = user

  async function refresh() {
    setError('')
    setLoading(true)
    try {
      const result = await api(productsUrl)
      setProducts(result.products)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refresh() }, [])

  async function signOut() {
    setSigningOut(true)
    try {
      await api('/api/session/logout/', { method: 'POST' })
      onLogout()
    } catch (failure) {
      setError(failure.message)
      setSigningOut(false)
    }
  }

  const all = products ?? []
  const lowCount = all.filter(isLow).length
  const units = all.reduce((total, product) => total + product.quantity, 0)
  const query = search.trim().toLowerCase()
  const visible = all.filter(product => (!lowOnly || isLow(product)) &&
    [product.name, product.sku].some(value => value.toLowerCase().includes(query)))
  const actions = permissions.adjust || permissions.edit || permissions.delete
  const open = (action, product = null) => setEditor({ action, product })

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[226px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-5 bg-[#112922] px-4 py-5 text-white lg:sticky lg:top-0 lg:h-screen lg:gap-10 lg:px-5 lg:py-8">
        <Brand />
        <nav aria-label="Inventory" className="flex flex-wrap gap-2 lg:flex-col">
          <button className={`nav-button ${!lowOnly ? 'selected' : ''}`} aria-pressed={!lowOnly} onClick={() => { setLowOnly(false); setSearch('') }}>
            <LayoutDashboard size={18} /> Products
          </button>
          <button className={`nav-button ${lowOnly ? 'selected' : ''}`} aria-pressed={lowOnly} onClick={() => { setLowOnly(true); setSearch('') }}>
            <TriangleAlert size={18} /> Low stock
          </button>
          {user.staff && <a className="nav-button" href="/admin/"><ShieldCheck size={18} /> Django admin</a>}
        </nav>
        <div className="flex min-w-0 items-center gap-3 border-t border-white/15 pt-4 lg:mt-auto">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-400/15 font-semibold text-emerald-200" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</div>
          <span className="truncate text-sm font-medium" title={user.username}>{user.username}</span>
          <button className="icon-button ml-auto text-white hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={signOut}><LogOut size={17} /></button>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-[1440px] min-w-0 px-4 py-7 sm:px-8 lg:py-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{lowOnly ? 'Low stock' : 'Products'}</h1>
            <p className="mt-2 text-sm text-slate-600">{lowOnly ? 'Products at or below their reorder level.' : 'Track product quantities and reorder levels.'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a className="button secondary" href={`${productsUrl}export/${lowOnly ? '?low=1' : ''}`}><ArrowDownToLine size={17} /> Export CSV</a>
            {permissions.add && <button className="button primary" onClick={() => open('add')}><Plus size={18} /> Add product</button>}
          </div>
        </div>
        <div className="mb-7 grid gap-3 sm:grid-cols-3">
          <Metric icon={Package} label="Products" value={products ? number.format(all.length) : '—'} tone="bg-emerald-50 text-emerald-800" />
          <Metric icon={Boxes} label="Units in stock" value={products ? number.format(units) : '—'} tone="bg-sky-50 text-sky-800" />
          <Metric icon={TriangleAlert} label="Low-stock products" value={products ? number.format(lowCount) : '—'} tone="bg-amber-50 text-amber-900" />
        </div>
        <Notice>{error}</Notice>
        <section className="panel mt-4 overflow-hidden" aria-labelledby="products-title">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <h2 id="products-title" className="font-semibold">{lowOnly ? 'Reorder list' : 'Product catalog'}</h2>
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Search by name or SKU</span>
              <Search size={17} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input type="search" className="search" placeholder="Search name or SKU" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="catalog">
              <thead><tr>
                {['Product', 'SKU', 'Quantity', 'Reorder level', 'Status', 'Updated'].map(label => <th key={label} scope="col">{label}</th>)}
                {actions && <th scope="col" className="text-right">Actions</th>}
              </tr></thead>
              <tbody>
                {visible.map(product => <ProductRow key={product.id} product={product} permissions={permissions} open={open} />)}
                {!visible.length && <tr><td colSpan={actions ? 7 : 6}><p role="status" className="py-10 text-center text-slate-600">
                  {loading ? 'Loading inventory…' : error && !products ? 'Inventory could not be loaded.' : query ? 'No matching products.' : lowOnly ? 'No products need reordering.' : 'No products yet.'}
                </p></td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      {editor && <ProductDialog {...editor} close={() => setEditor(null)} onSaved={() => { setEditor(null); refresh() }} />}
    </div>
  )
}

function App() {
  const [user, setUser] = useState(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/session/').then(result => setUser(result.user)).catch(failure => {
      setError(failure.message)
      setUser(null)
    })
  }, [])

  if (user === undefined) return <p role="status" className="p-8">Loading Cloud Inventory…</p>
  if (error) return <main className="mx-auto max-w-md p-8"><Notice>{error}</Notice><button className="button secondary mt-4" onClick={() => window.location.reload()}>Retry</button></main>
  return user ? <Inventory user={user} onLogout={() => setUser(null)} /> : <Login onLogin={setUser} />
}

createRoot(document.getElementById('root')).render(<App />)
