const API = process.env.API_URL || 'http://localhost:5000';

const json = async (res) => {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
};

const randomEmail = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;

async function register(name, email, password) {
  const res = await fetch(`${API}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const body = await json(res);
  if (!res.ok) {
    throw new Error(`register failed (${res.status}): ${JSON.stringify(body)}`);
  }
  if (!body?.token) {
    throw new Error(`register returned no token: ${JSON.stringify(body)}`);
  }
  return body.token;
}

async function api(path, token, method = 'GET', payload) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const body = await json(res);
  return { status: res.status, body };
}

async function main() {
  const password = 'password123';
  const emailA = randomEmail('usera');
  const emailB = randomEmail('userb');

  const tokenA = await register('User A', emailA, password);
  const tokenB = await register('User B', emailB, password);

  const createA = await api('/api/projects', tokenA, 'POST', {
    title: 'A Secret Project',
    description: 'Owned by A',
    technologies: ['Node', 'React'],
    status: 'in-progress',
  });

  if (createA.status !== 201 || !createA.body?._id) {
    throw new Error(`create project as A failed: ${JSON.stringify(createA)}`);
  }

  const createdId = createA.body._id;

  const listA = await api('/api/projects', tokenA, 'GET');
  const listB = await api('/api/projects', tokenB, 'GET');

  if (listA.status !== 200 || !Array.isArray(listA.body)) {
    throw new Error(`list A failed: ${JSON.stringify(listA)}`);
  }
  if (listB.status !== 200 || !Array.isArray(listB.body)) {
    throw new Error(`list B failed: ${JSON.stringify(listB)}`);
  }

  const aHas = listA.body.some((p) => String(p._id) === String(createdId));
  const bHas = listB.body.some((p) => String(p._id) === String(createdId));

  if (!aHas) {
    throw new Error('A cannot see its own created project');
  }
  if (bHas) {
    throw new Error('B can see A project (isolation failed)');
  }

  const updateByB = await api(`/api/projects/${encodeURIComponent(createdId)}`, tokenB, 'PUT', {
    title: 'B tries takeover',
  });

  const deleteByB = await api(`/api/projects/${encodeURIComponent(createdId)}`, tokenB, 'DELETE');

  if (updateByB.status !== 404) {
    throw new Error(`B update should be 404, got ${updateByB.status}: ${JSON.stringify(updateByB.body)}`);
  }
  if (deleteByB.status !== 404) {
    throw new Error(`B delete should be 404, got ${deleteByB.status}: ${JSON.stringify(deleteByB.body)}`);
  }

  const updateByA = await api(`/api/projects/${encodeURIComponent(createdId)}`, tokenA, 'PUT', {
    title: 'A Updated Project',
    status: 'completed',
  });

  if (updateByA.status !== 200 || String(updateByA.body?.title || '') !== 'A Updated Project') {
    throw new Error(`A update failed: ${JSON.stringify(updateByA)}`);
  }

  const deleteByA = await api(`/api/projects/${encodeURIComponent(createdId)}`, tokenA, 'DELETE');

  if (deleteByA.status !== 204) {
    throw new Error(`A delete failed: ${JSON.stringify(deleteByA)}`);
  }

  const finalA = await api('/api/projects', tokenA, 'GET');
  const finalHas = Array.isArray(finalA.body) && finalA.body.some((p) => String(p._id) === String(createdId));
  if (finalA.status !== 200 || finalHas) {
    throw new Error(`A final list invalid: ${JSON.stringify(finalA)}`);
  }

  const summary = {
    api: API,
    users: { emailA, emailB },
    createdId,
    checks: {
      aCanSeeOwn: aHas,
      bCannotSeeA: !bHas,
      bCannotUpdateA: updateByB.status === 404,
      bCannotDeleteA: deleteByB.status === 404,
      aCanUpdateOwn: updateByA.status === 200,
      aCanDeleteOwn: deleteByA.status === 204,
      aProjectRemovedAfterDelete: !finalHas,
    },
    statuses: {
      createA: createA.status,
      listA: listA.status,
      listB: listB.status,
      updateByB: updateByB.status,
      deleteByB: deleteByB.status,
      updateByA: updateByA.status,
      deleteByA: deleteByA.status,
      finalA: finalA.status,
    },
  };

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('ISOLATION_TEST_FAILED');
  console.error(err?.stack || err?.message || String(err));
  process.exit(1);
});
