import React, { useEffect, useMemo, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const DEV_TELEGRAM_ID = import.meta.env.VITE_DEV_TELEGRAM_ID as string | undefined;

type User = {
  id: string;
  telegramId: string;
  displayName: string;
  role: 'coach' | 'parent';
};

type Competition = {
  id: string;
  title?: string | null;
  location: string;
  date: string;
  allowedBirthYears: number[];
};

type Child = {
  id: string;
  fullName: string;
  birthYear: number;
  weightKg: number;
};

type Registration = {
  id: string;
  status: 'active' | 'canceled';
  competition: Competition;
  child: Child;
};

const tg = (window as any).Telegram?.WebApp;

async function api(path: string, options: RequestInit = {}) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };

  const initData = tg?.initData;
  if (initData) {
    headers['X-Init-Data'] = initData;
  } else if (DEV_TELEGRAM_ID) {
    headers['X-Dev-Telegram-Id'] = DEV_TELEGRAM_ID;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Request failed');
  }

  return data;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [children, setChildren] = useState<Child[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);

  const [filters, setFilters] = useState({ from: '', to: '', q: '' });

  const [competitionForm, setCompetitionForm] = useState({
    title: '',
    location: '',
    date: '',
    allowedBirthYears: ''
  });

  const [childForm, setChildForm] = useState({
    id: '',
    fullName: '',
    birthYear: '',
    weightKg: ''
  });

  const [registrationForm, setRegistrationForm] = useState({
    competitionId: '',
    childId: ''
  });

  useEffect(() => {
    tg?.ready();
    tg?.expand();
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const me = await api('/api/me');
        setUser(me.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Ошибка авторизации');
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  useEffect(() => {
    if (!user) return;

    if (user.role === 'coach') {
      loadCompetitions(true);
    }

    if (user.role === 'parent') {
      loadCompetitions(false);
      loadChildren();
      loadRegistrations();
    }
  }, [user]);

  async function loadCompetitions(mine: boolean) {
    const params = new URLSearchParams();
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.q) params.set('q', filters.q);
    if (mine) params.set('mine', '1');

    const data = await api(`/api/competitions?${params.toString()}`);
    setCompetitions(data.competitions);
  }

  async function loadChildren() {
    const data = await api('/api/children');
    setChildren(data.children);
  }

  async function loadRegistrations() {
    const data = await api('/api/registrations');
    setRegistrations(data.registrations);
  }

  async function handleCreateCompetition(event: React.FormEvent) {
    event.preventDefault();
    const years = competitionForm.allowedBirthYears
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => Number(value))
      .filter((value) => !Number.isNaN(value));

    await api('/api/competitions', {
      method: 'POST',
      body: JSON.stringify({
        title: competitionForm.title || undefined,
        location: competitionForm.location,
        date: competitionForm.date,
        allowedBirthYears: years.length > 0 ? years : undefined
      })
    });

    setCompetitionForm({ title: '', location: '', date: '', allowedBirthYears: '' });
    await loadCompetitions(true);
  }

  async function handleSaveChild(event: React.FormEvent) {
    event.preventDefault();

    const payload = {
      fullName: childForm.fullName,
      birthYear: Number(childForm.birthYear),
      weightKg: Number(childForm.weightKg)
    };

    if (!childForm.id) {
      await api('/api/children', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    } else {
      await api(`/api/children/${childForm.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
    }

    setChildForm({ id: '', fullName: '', birthYear: '', weightKg: '' });
    await loadChildren();
  }

  async function handleRegister(event: React.FormEvent) {
    event.preventDefault();

    await api('/api/registrations', {
      method: 'POST',
      body: JSON.stringify(registrationForm)
    });

    setRegistrationForm({ competitionId: '', childId: '' });
    await loadRegistrations();
  }

  async function handleCancel(registrationId: string, status: 'active' | 'canceled') {
    await api(`/api/registrations/${registrationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: status === 'active' ? 'canceled' : 'active' })
    });

    await loadRegistrations();
  }

  const competitionOptions = useMemo(
    () => competitions.map((comp) => ({
      value: comp.id,
      label: `${comp.title ?? 'Без названия'} — ${comp.location} — ${comp.date.slice(0, 10)}`
    })),
    [competitions]
  );

  const childOptions = useMemo(
    () => children.map((child) => ({
      value: child.id,
      label: `${child.fullName} (${child.birthYear}, ${child.weightKg} кг)`
    })),
    [children]
  );

  if (loading) {
    return <div className="container">Загрузка...</div>;
  }

  if (error) {
    return <div className="container error">{error}</div>;
  }

  if (!user) {
    return <div className="container error">Пользователь не найден</div>;
  }

  return (
    <div className="container">
      <header>
        <div>
          <h1>Регистрация на соревнования</h1>
          <p>Пользователь: {user.displayName}</p>
        </div>
        <span className="role">Роль: {user.role === 'coach' ? 'Тренер' : 'Родитель'}</span>
      </header>

      {user.role === 'coach' && (
        <section>
          <h2>Создать соревнование</h2>
          <form onSubmit={handleCreateCompetition} className="card">
            <label>
              Название (опционально)
              <input
                type="text"
                value={competitionForm.title}
                onChange={(event) => setCompetitionForm({ ...competitionForm, title: event.target.value })}
              />
            </label>
            <label>
              Адрес / место проведения
              <input
                type="text"
                required
                value={competitionForm.location}
                onChange={(event) => setCompetitionForm({ ...competitionForm, location: event.target.value })}
              />
            </label>
            <label>
              Дата
              <input
                type="date"
                required
                value={competitionForm.date}
                onChange={(event) => setCompetitionForm({ ...competitionForm, date: event.target.value })}
              />
            </label>
            <label>
              Допущенные годы (через запятую)
              <input
                type="text"
                placeholder="2012, 2013, 2014"
                value={competitionForm.allowedBirthYears}
                onChange={(event) => setCompetitionForm({ ...competitionForm, allowedBirthYears: event.target.value })}
              />
            </label>
            <button type="submit">Создать</button>
          </form>

          <h2>Мои соревнования</h2>
          <div className="list">
            {competitions.map((comp) => (
              <div className="card" key={comp.id}>
                <strong>{comp.title ?? 'Без названия'}</strong>
                <div>{comp.location}</div>
                <div>{comp.date.slice(0, 10)}</div>
                {comp.allowedBirthYears.length > 0 && (
                  <div>Годы: {comp.allowedBirthYears.join(', ')}</div>
                )}
              </div>
            ))}
            {competitions.length === 0 && <div className="muted">Пока нет соревнований.</div>}
          </div>
        </section>
      )}

      {user.role === 'parent' && (
        <section>
          <h2>Соревнования</h2>
          <div className="filters">
            <input
              type="date"
              value={filters.from}
              onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            />
            <input
              type="date"
              value={filters.to}
              onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            />
            <input
              type="text"
              placeholder="Адрес"
              value={filters.q}
              onChange={(event) => setFilters({ ...filters, q: event.target.value })}
            />
            <button type="button" onClick={() => loadCompetitions(false)}>Показать</button>
          </div>
          <div className="list">
            {competitions.map((comp) => (
              <div className="card" key={comp.id}>
                <strong>{comp.title ?? 'Без названия'}</strong>
                <div>{comp.location}</div>
                <div>{comp.date.slice(0, 10)}</div>
                {comp.allowedBirthYears.length > 0 && (
                  <div>Годы: {comp.allowedBirthYears.join(', ')}</div>
                )}
              </div>
            ))}
            {competitions.length === 0 && <div className="muted">Нет доступных соревнований.</div>}
          </div>

          <h2>Дети</h2>
          <form onSubmit={handleSaveChild} className="card">
            <label>
              ФИО
              <input
                type="text"
                required
                value={childForm.fullName}
                onChange={(event) => setChildForm({ ...childForm, fullName: event.target.value })}
              />
            </label>
            <label>
              Год рождения
              <input
                type="number"
                required
                value={childForm.birthYear}
                onChange={(event) => setChildForm({ ...childForm, birthYear: event.target.value })}
              />
            </label>
            <label>
              Вес (кг)
              <input
                type="number"
                required
                value={childForm.weightKg}
                onChange={(event) => setChildForm({ ...childForm, weightKg: event.target.value })}
              />
            </label>
            <button type="submit">{childForm.id ? 'Сохранить' : 'Добавить'}</button>
          </form>
          <div className="list">
            {children.map((child) => (
              <div className="card" key={child.id}>
                <strong>{child.fullName}</strong>
                <div>{child.birthYear} г.р.</div>
                <div>{child.weightKg} кг</div>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setChildForm({
                    id: child.id,
                    fullName: child.fullName,
                    birthYear: String(child.birthYear),
                    weightKg: String(child.weightKg)
                  })}
                >
                  Редактировать
                </button>
              </div>
            ))}
            {children.length === 0 && <div className="muted">Добавьте ребенка для регистрации.</div>}
          </div>

          <h2>Регистрация</h2>
          <form onSubmit={handleRegister} className="card">
            <label>
              Соревнование
              <select
                required
                value={registrationForm.competitionId}
                onChange={(event) => setRegistrationForm({ ...registrationForm, competitionId: event.target.value })}
              >
                <option value="">Выберите соревнование</option>
                {competitionOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label>
              Ребенок
              <select
                required
                value={registrationForm.childId}
                onChange={(event) => setRegistrationForm({ ...registrationForm, childId: event.target.value })}
              >
                <option value="">Выберите ребенка</option>
                {childOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <button type="submit">Зарегистрировать</button>
          </form>

          <h2>Мои заявки</h2>
          <div className="list">
            {registrations.map((reg) => (
              <div className="card" key={reg.id}>
                <strong>{reg.child.fullName}</strong>
                <div>{reg.competition.title ?? 'Без названия'} — {reg.competition.location}</div>
                <div>{reg.competition.date.slice(0, 10)}</div>
                <div>Статус: {reg.status === 'active' ? 'Активна' : 'Отменена'}</div>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => handleCancel(reg.id, reg.status)}
                >
                  {reg.status === 'active' ? 'Отменить' : 'Восстановить'}
                </button>
              </div>
            ))}
            {registrations.length === 0 && <div className="muted">Нет регистраций.</div>}
          </div>
        </section>
      )}
    </div>
  );
}
