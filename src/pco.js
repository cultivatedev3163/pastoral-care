// A small Planning Center People API client that acts with one person's OAuth token.

export class PcoError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export class Pco {
  constructor(cfg, accessToken) {
    this.base = cfg.pcoBase;
    this.token = accessToken;
  }

  async request(method, path, body) {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const text = await res.text();
    if (!res.ok) {
      let msg = text.slice(0, 300);
      try {
        const j = JSON.parse(text);
        msg = (j.errors || []).map((e) => e.detail || e.title).join('; ') || msg;
      } catch {}
      throw new PcoError(res.status, `Planning Center ${res.status}: ${msg}`);
    }
    return text ? JSON.parse(text) : null;
  }

  get(path) {
    return this.request('GET', path);
  }

  // Follows `links.next` up to maxPages. Returns { data, included }.
  async getAll(path, maxPages = 10) {
    const data = [];
    const included = [];
    let next = path;
    for (let i = 0; next && i < maxPages; i++) {
      const page = await this.get(next);
      data.push(...(page.data || []));
      included.push(...(page.included || []));
      const link = page.links && page.links.next;
      next = link ? link.replace(this.base, '') : null;
    }
    return { data, included };
  }

  me() {
    return this.get('/people/v2/me');
  }

  // All values of one custom field, as [{ id, personId, value }].
  async fieldValues(fieldDefinitionId) {
    const { data } = await this.getAll(
      `/people/v2/field_data?where[field_definition_id]=${fieldDefinitionId}&per_page=100`
    );
    return data.map((d) => ({
      id: d.id,
      personId: d.relationships?.customizable?.data?.id,
      value: d.attributes.value,
    }));
  }

  // People with emails and phone numbers, fetched in chunks by id.
  async peopleByIds(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      const { data, included } = await this.getAll(
        `/people/v2/people?where[id]=${chunk.join(',')}&include=emails,phone_numbers&per_page=100`
      );
      out.push(...data.map((p) => shapePerson(p, included)));
    }
    return out;
  }

  async person(id) {
    const page = await this.get(`/people/v2/people/${id}?include=emails,phone_numbers`);
    return shapePerson(page.data, page.included || []);
  }

  // Notes in one category, newest first, created since `sinceIso`.
  async notesInCategory(categoryId, sinceIso, maxPages = 6) {
    const since = sinceIso ? `&where[created_at][gte]=${encodeURIComponent(sinceIso)}` : '';
    const { data } = await this.getAll(
      `/people/v2/notes?where[note_category_id]=${categoryId}${since}&order=-created_at&per_page=100`,
      maxPages
    );
    return data.map(shapeNote);
  }

  async notesForPerson(personId, categoryId) {
    const { data } = await this.getAll(
      `/people/v2/people/${personId}/notes?where[note_category_id]=${categoryId}&order=-created_at&per_page=100`,
      3
    );
    return data.map(shapeNote);
  }

  async fieldDataForPerson(personId) {
    const { data } = await this.getAll(`/people/v2/people/${personId}/field_data?per_page=100`, 2);
    return data.map((d) => ({
      id: d.id,
      fieldId: d.relationships?.field_definition?.data?.id,
      value: d.attributes.value,
    }));
  }

  createNote(personId, categoryId, text, displayDateIso) {
    return this.request('POST', `/people/v2/people/${personId}/notes`, {
      data: {
        type: 'Note',
        attributes: {
          note: text,
          note_category_id: Number(categoryId),
          display_date: displayDateIso,
        },
      },
    }).then((r) => shapeNote(r.data));
  }

  // Sets a custom field on a person: updates the existing value, creates one, or clears it.
  async setField(personId, fieldId, value, existingDatumId) {
    if (value === null || value === '') {
      if (existingDatumId) await this.request('DELETE', `/people/v2/field_data/${existingDatumId}`);
      return null;
    }
    if (existingDatumId) {
      return this.request('PATCH', `/people/v2/field_data/${existingDatumId}`, {
        data: { type: 'FieldDatum', id: existingDatumId, attributes: { value: String(value) } },
      });
    }
    return this.request('POST', `/people/v2/people/${personId}/field_data`, {
      data: {
        type: 'FieldDatum',
        attributes: { field_definition_id: Number(fieldId), value: String(value) },
      },
    });
  }
}

function shapePerson(p, included) {
  const byKey = new Map(included.map((i) => [`${i.type}:${i.id}`, i]));
  const rel = (name) =>
    (p.relationships?.[name]?.data || []).map((r) => byKey.get(`${r.type}:${r.id}`)).filter(Boolean);
  const emails = rel('emails');
  const phones = rel('phone_numbers');
  const pick = (list) => (list.find((x) => x.attributes.primary) || list[0])?.attributes;
  const a = p.attributes;
  return {
    id: p.id,
    firstName: a.nickname || a.first_name || '',
    lastName: a.last_name || '',
    name: a.name || [a.nickname || a.first_name, a.last_name].filter(Boolean).join(' '),
    avatar: a.avatar && !/no_photo|placeholder/i.test(a.avatar) ? a.avatar : null,
    email: pick(emails)?.address || null,
    phone: pick(phones)?.number || null,
    phoneE164: pick(phones)?.e164 || null,
    createdAt: a.created_at,
  };
}

function shapeNote(n) {
  return {
    id: n.id,
    personId: String(n.attributes.person_id ?? n.relationships?.person?.data?.id ?? ''),
    createdById: String(n.attributes.created_by_id ?? ''),
    text: n.attributes.note || '',
    date: n.attributes.display_date || n.attributes.created_at,
    createdAt: n.attributes.created_at,
  };
}
