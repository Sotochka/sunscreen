"""Integration checks against the running LOCAL Worker. No third-party dependencies."""
import json
import urllib.request
import urllib.error
import uuid

BASE = 'http://127.0.0.1:8787/api'

def request(path, method='GET', data=None, status=200, origin=None):
    headers = {'Content-Type': 'application/json'}
    if origin:
        headers['Origin'] = origin
    req = urllib.request.Request(BASE + path, method=method, headers=headers, data=None if data is None else json.dumps(data).encode())
    try:
        response = urllib.request.urlopen(req)
    except urllib.error.HTTPError as error:
        response = error
    result = json.load(response)
    assert response.status == status, (path, response.status, result)
    return result

assert request('/session')['development'], 'Only run these checks against local development.'
assert request('/session/bootstrap', 'POST', {})['status'] == 'approved'
assert request('/session/bootstrap', 'POST', {})['role'] == 'owner'
owner = next(m for m in request('/members') if m['role'] == 'owner')
request('/members/' + owner['id'], 'PATCH', dict(version=owner['version'], status='revoked'), 409)
unique = str(uuid.uuid4())[:8]
recipe_data = dict(title=f'Integration soup {unique}', description='Temporary local test', servings=4, minutes=20, emoji='🍲', color='green', tags=['Test'], ingredients=[dict(name='Stock', quantity=1, unit='litre')], steps=['Simmer gently.'], source='')
recipe = request('/recipes', 'POST', recipe_data, 201)
recipe_id = recipe['id']
created_meals = []
try:
    assert request('/recipes/' + recipe_id)['title'] == recipe_data['title']
    updated = request('/recipes/' + recipe_id, 'PUT', dict(version=1, recipe={**recipe_data, 'title': 'Updated soup ' + unique}))
    assert updated['version'] == 2
    request('/recipes/' + recipe_id, 'PUT', dict(version=1, recipe=recipe_data), 409)
    favored = request('/recipes/' + recipe_id, 'PATCH', dict(version=2, favorite=True))
    assert favored['favorite'] and favored['version'] == 3
    request('/recipes', 'POST', recipe_data, 403, origin='https://another.example')
    request('/menu', 'POST', dict(date='2026-02-30', meal='dinner', recipeId=recipe_id, text='', servings=4), 400)
    # Use a far-future empty week, leaving the sample/current family plan alone.
    start, end, target = '2096-05-07', '2096-05-13', '2096-05-14'
    assert not request(f'/menu?start={start}&end=2096-05-20'), 'Test weeks must be empty.'
    entry = request('/menu', 'POST', dict(date=start, meal='dinner', recipeId=recipe_id, text='', servings=6), 201)
    created_meals.append((entry['id'], 1))
    menu = request(f'/menu?start={start}&end={end}')
    assert menu[0]['recipe']['id'] == recipe_id and menu[0]['servings'] == 6
    copy = request('/menu/copy', 'POST', dict(start=target))
    assert copy['count'] == 1
    copied = request(f'/menu?start={target}&end=2096-05-20')
    created_meals.append((copied[0]['id'], 1))
    request('/menu/copy', 'POST', dict(start=target), 409)
    moved = request('/menu/' + entry['id'], 'PATCH', dict(version=1, date='2096-05-08', meal='lunch', servings=2))
    created_meals[0] = (moved['id'], 2)
    request('/menu/' + entry['id'], 'DELETE', dict(version=1), 409)
    archived = request('/recipes/' + recipe_id, 'PATCH', dict(version=3, archived=True))
    assert archived['archived']
    assert not any(r['id'] == recipe_id for r in request('/recipes'))
    preserved = request(f'/menu?start={start}&end={end}')
    assert preserved[0]['recipe']['archived']
    request('/menu', 'POST', dict(date=start, meal='dinner', recipeId=recipe_id, text='', servings=4), 400)
    exported = request('/export')
    assert exported['formatVersion'] == 2 and any(r['id'] == recipe_id for r in exported['recipes'])
    request('/does-not-exist', status=404)
    print('PASS: D1 persistence, updates, conflicts, favorites, date validation, origin checks, menu copy/move/delete, archive preservation, export, and API 404.')
finally:
    for meal_id, version in created_meals:
        request('/menu/' + meal_id, 'DELETE', dict(version=version))
    current = request('/recipes/' + recipe_id)
    if not current['archived']:
        request('/recipes/' + recipe_id, 'PATCH', dict(version=current['version'], archived=True))
