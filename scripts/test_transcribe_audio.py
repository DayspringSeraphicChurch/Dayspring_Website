"""python -m unittest scripts/test_transcribe_audio.py   (no network, no keys)"""
import os, sys, unittest
from unittest import mock

os.environ.update(SUPABASE_URL='https://x.test', SUPABASE_SERVICE_ROLE_KEY='k', GEMINI_API_KEY='SECRET')
sys.path.insert(0, os.path.dirname(__file__))
import transcribe_audio as t  # noqa: E402

GUIDE = {'summary': ['a'], 'highlights': [{'point': 'b', 'detail': 'c'}, {'point': 'd'}], 'scriptures': ['John 3:16']}
GOOD = {'items': [{'id': k, 'verdict': 'yes', 'heard': 'at 5:00'} for k in ('S1', 'H1', 'H2', 'R1')], 'audible': 97, 'cleanliness': 95, 'concerns': []}


def reply(status, answer=None, quota=''):
    r = mock.Mock(status_code=status)
    r.json.return_value = {'error': {'details': [{'violations': [{'quotaId': quota}]}]}} if status == 429 else \
        {'candidates': [{'content': {'parts': [{'text': t.json.dumps(answer)}]}}]}
    r.raise_for_status.side_effect = None if status < 400 else t.requests.HTTPError(f'{status} for url ?key=SECRET')
    return r


class Rule(unittest.TestCase):
    def test_titles(self):
        yes = ['THE BIG PICTURE - Wisdom', 'THE BIG PICTURE _ Part 11', 'Grace_Pt 1', "The 3p's Of The Man In Christ PT.7 - Pastor Sam Makanju",
               'Following Jesus l Pst Sam Makanju l 14th Dec 2025', 'Following Jesus Pt 2', "GAP '26 - DAY 2 - PST. SOLA_ STRENGTH TO STRENGTH_01",
               'CAMP NEHEMIAH 2026_PLENARY SESSION 1', 'SWC DAY 2 Groaning Giving Going Pst Sam Makanju 31st Jan 2025', 'MIRACLE SERVICE | MARCH 2026',
               'Specical Prayer Meeting', 'Day 3 Sept 2026 Fasting', 'Resounding Victory 1 Pst. Sam Makanju 2nd Mar. 2025',
               'Resounding Victory 2 Pst. Sam Makanju 2nd Mar. 2025', 'Easter Sunday Pst Sam Makanju 20 Apr 2025', 'vigil 24/04/26',
               'Shilo Sunday 5 Pst Sam Makanju 2nd Feb. 2025', 'Word Feast Day 2_Session 2_The Gospel of His Grace _ Pst Sam Makanju…',
               'Church, Politics and Governance', 'Church, Politics and Governance_Part 2']
        yes += ['BIBLE STUDY 19/06/2025', 'Discovery Bible Study 7th Aug 25', 'Gratitude', "Words Don't Die", 'Covenant',
                'Charge - Pst Sam Makanju  - 30th Mar. 2025', 'Why Do We Come To Church.mp3', 'Prophetic Declaration']
        no = ['PRAYER HOUR 10TH MARCH, 2026', 'PRAYER HOUR - DEC 1ST', 'PRAYER HOUR_14TH OCT 2025', 'PRAYER MEETING 16 JUNE, 2026', 'PRAYER MEETING',
              'Tuesday Prayer Meeting 12th Aug 2025 - Pst Sam Makanju', 'Traveling prayer 2nd July', 'NMNM (New Morning New Mercy) \u2014 Thu, 2 Jul 2026',
              ]
        for x in yes + no:
            self.assertEqual(t.why_not({'title': x, 'posted_at': '2026-01-05', 'duration': 3600}), None if x in yes else t.OUTSIDE, x)
        self.assertEqual(t.why_not({'title': 'Grace_Pt 1', 'posted_at': '2024-12-29'}), t.OUTSIDE)

    def test_the_team_decides_when_unsure(self):
        why = lambda title, minutes: t.why_not({'title': title, 'posted_at': '2026-01-05', 'duration': minutes * 60})
        for title, minutes in (('Gratitude', 201), ('7 HOURS | 7 DAYS | DAY 1', 359), ("GAP '26 - DAY 3 - BALOGUN.mp3", 9), ('TUESDAY 22/06/2026', 87), ('2025-07-01', 82),
                               ('Pst Sam Makanju', 78), ('Media_Technical Unit Presentation', 3), ('Day 2 ISC Second Ministration', 63), ('', 60), (None, 60)):
            self.assertTrue((why(title, minutes) or '').startswith(t.UNSURE), (title, why(title, minutes)))
        for title, minutes in (('Gratitude', 200), ('Covenant', 10), ('Covenant', 0), ('Vigil 24/04/26', 180)):
            self.assertIsNone(why(title, minutes), title)
        self.assertEqual(why('Closing Hymn and CAC', 10), 'song, not a sermon')
        self.assertEqual(why('PRAYER HOUR - DEC 1ST', 250), t.OUTSIDE)


class Rating(unittest.TestCase):
    def rate(self, **change):
        return t.rate(GUIDE, {**GOOD, **change})

    def test_good(self):
        self.assertEqual(self.rate(), {'rating': 95, 'certainty': 100, 'cleanliness': 95, 'concerns': []})

    def test_92_waits_93_goes(self):
        self.assertFalse(self.rate(cleanliness=92.9)['rating'] > t.PUBLISH_ABOVE)
        self.assertTrue(self.rate(cleanliness=93)['rating'] > t.PUBLISH_ABOVE)

    def test_sound_counts_only_below_80(self):
        fine = self.rate(audible=80)
        self.assertEqual((fine['certainty'], fine['concerns']), (100, []))
        poor = self.rate(audible=79)
        self.assertEqual((poor['certainty'], poor['concerns'][0]['about']), (79, 'Recording'))
        self.assertEqual(self.rate(audible=88, items=GOOD['items'][:3])['certainty'], 75)  # a point not found still counts

    def test_never_publishes_on_gaps(self):
        for bad in ({'items': GOOD['items'][:3]}, {'items': []}, {'audible': None}, {'cleanliness': 'good'},
                    {'items': [{**x, 'heard': ''} for x in GOOD['items']]},
                    {'concerns': [{'about': 'Prayer', 'issue': 'names a sick person', 'major': True}]}):
            got = self.rate(**bad)
            self.assertLessEqual(got['rating'], 92, bad)
            self.assertTrue(got['concerns'], bad)
        self.assertLessEqual(t.rate({'summary': [], 'highlights': []}, GOOD)['rating'], 92)

    def test_one_wrong_point_in_many(self):
        g = {**GUIDE, 'scriptures': [f'Psalm {i}' for i in range(40)]}
        items = [{'id': k, 'verdict': 'yes', 'heard': 'x'} for k in t.check_items(g)]
        items[1] = {'id': items[1]['id'], 'verdict': 'no', 'issue': 'Never said.'}
        self.assertEqual(t.rate(g, {**GOOD, 'items': items})['certainty'], 85)


@mock.patch.object(t.time, 'sleep')
class Asking(unittest.TestCase):
    INFO = {'mimeType': 'audio/mpeg', 'uri': 'u'}

    def setUp(self):
        t.USED.clear(); t.GONE.clear()

    def ask(self, *replies):
        with mock.patch.object(t.requests, 'post', side_effect=replies) as p:
            try:
                return t.ask(self.INFO, 'p', ['a', 'b'])
            finally:
                self.calls = p.call_count

    def test_next_model_when_used_up(self, _):
        self.assertEqual(self.ask(reply(429, quota='PerDay'), reply(200, {'x': 1})), ({'x': 1}, 'b'))
        self.assertEqual(t.USED, {'a'})

    def test_used_up_is_not_hidden_by_a_missing_model(self, _):
        with self.assertRaises(t.UsedUp):
            self.ask(reply(429, quota='PerDay'), reply(404))

    def test_busy(self, _):
        with self.assertRaises(t.Busy):
            self.ask(reply(503), reply(429, quota='PerDay'), reply(503))
        self.assertEqual(self.calls, 3)

    def test_busy_model_is_asked_again_only_after_the_others(self, _):
        self.assertEqual(self.ask(reply(503), reply(503), reply(200, {'x': 1}))[1], 'a')

    def test_incomplete_or_late_answers_go_to_the_next_model(self, _):
        whole = lambda out: t.answered(out, ['S1', 'H1'])
        half, full = {'items': [{'id': 'H1'}]}, [{'id': 'S1'}, {'id': 'H1'}]
        with mock.patch.object(t.requests, 'post', side_effect=[reply(200, half), reply(200, full)]):
            self.assertEqual(t.ask(self.INFO, 'p', ['a', 'b'], whole), ({'items': full}, 'b'))  # a bare list is understood
        with mock.patch.object(t.requests, 'post', side_effect=[t.requests.ReadTimeout(), reply(200, {'x': 1})]):
            self.assertEqual(t.ask(self.INFO, 'p', ['a', 'b'])[1], 'b')
        with mock.patch.object(t.requests, 'post', side_effect=[reply(200, half)] * 9) as p, self.assertRaises(ValueError):
            t.ask(self.INFO, 'p', list('abcdefgh'), whole)
        self.assertEqual(p.call_count, 3)

    def test_per_minute_limit_is_not_the_daily_one(self, _):
        self.assertEqual(self.ask(reply(429, quota='PerMinute'), reply(200, [{'x': 1}]))[1], 'b')
        self.assertEqual(t.USED, set())


class Order(unittest.TestCase):
    def test_new_and_asked_first_then_drafts_then_the_rest(self):
        base = {'error': None, 'rating': None, 'tries': 0, 'retry_at': None, 'held': False, 'concerns': [], 'corrections': 0}
        have = [{**base, 'audio_id': 5, 'status': 'pending', 'error': 'timed out', 'tries': 2}, {**base, 'audio_id': 4, 'status': 'ready'},
                {**base, 'audio_id': 3, 'status': 'pending', 'error': 'back in the queue'}, {**base, 'audio_id': 1, 'status': 'pending'},
                {**base, 'audio_id': 2, 'status': 'ready', 'rating': 85, 'concerns': [{'about': 'Missing section', 'issue': 'x'}]}]
        rows = [{'id': i, 'title': 'Covenant', 'posted_at': f'2026-01-0{i}'} for i in (6, 5, 4, 3, 2, 1)]
        with mock.patch.object(t, 'sb', side_effect=[have, rows]):
            self.assertEqual([r['id'] for r in t.todo()], [6, 1, 4, 2, 5, 3])

    def test_long_recordings_are_played_faster(self):
        self.assertEqual([t.speed({'duration': m * 60}) for m in (60, 119)], [1, 1])
        for m in (125, 155, 240):
            self.assertLessEqual(m / t.speed({'duration': m * 60}), t.PLAY_WITHIN)
        self.assertLessEqual(t.speed({'duration': 155 * 60}), 1.31)


class Flow(unittest.TestCase):
    """main() against a tiny in-memory table."""
    def run_job(self, tx, answers, title='Grace_Pt 1'):
        self.tx = {'audio_id': 1, 'error': None, 'rating': None, 'tries': 0, 'retry_at': None, 'updated_at': 'v1', 'model': None, 'held': False, 'concerns': [], 'corrections': 0, 'topics': [], 'guide': GUIDE, **tx} if tx else None

        def sb(method, path, **kw):
            if method == 'GET' and path.startswith('audio_messages'):
                return [{'id': 1, 'title': title, 'duration': 600, 'posted_at': '2026-01-05', 'audio_url': 'u', 'mime': 'audio/mpeg'}]
            if method == 'GET':
                return [dict(self.tx)] if self.tx else []
            if method == 'PATCH' and kw['params']['updated_at'] != f"eq.{self.tx['updated_at']}":
                return []
            self.tx = {**(self.tx or {'tries': 0, 'held': False, 'rating': None, 'retry_at': None, 'concerns': [], 'corrections': 0, 'topics': []}), **kw['json']}
            return [dict(self.tx)]
        got = mock.MagicMock(); got.__enter__.return_value.iter_content.return_value = [b'x']
        t.USED.clear(); t.GONE.clear()
        with mock.patch.object(t, 'sb', sb), mock.patch.object(t.requests, 'get', return_value=got), mock.patch.object(t.requests, 'delete'), \
                mock.patch.object(t, 'gemini_upload', return_value={'mimeType': 'audio/mpeg', 'uri': 'u', 'name': 'files/1'}), \
                mock.patch.object(t, 'ask', side_effect=answers) as a:
            t.main()
        self.asked = a.call_count
        return self.tx

    def test_new_message_is_written_rated_and_published(self):
        r = self.run_job(None, [({**GUIDE, 'topics': []}, 'm'), (GOOD, 'n')])
        self.assertEqual((r['status'], r['rating'], r['approved_by']), ('approved', 95, None))

    def test_low_rating_is_corrected_once_then_published(self):
        r = self.run_job({'status': 'ready'}, [({**GOOD, 'cleanliness': 80}, 'n'), ({**GUIDE}, 'm'), (GOOD, 'n')])
        self.assertEqual((r['status'], r['rating'], r['corrections']), ('approved', 95, 1))

    def test_still_low_after_one_correction_waits_with_notes(self):
        low = ({**GOOD, 'cleanliness': 80}, 'n')
        r = self.run_job({'status': 'ready'}, [low, ({**GUIDE}, 'm'), low])
        self.assertEqual((r['status'], r['rating'], len(r['concerns']), self.asked), ('ready', 80, 1, 3))
        self.run_job(r, []); self.assertEqual(self.asked, 0)

    def test_nothing_to_correct_when_only_the_sound_is_poor(self):
        r = self.run_job({'status': 'ready'}, [({**GOOD, 'audible': 70}, 'n')])
        self.assertEqual((r['status'], r['rating'], r['corrections']), ('ready', 70, 0))

    def test_team_guides_are_never_corrected(self):
        r = {'status': 'ready', 'rating': 80, 'concerns': [{'about': 'Highlight 1', 'issue': 'x'}], 'held': True}
        self.run_job(r, []); self.assertEqual(self.asked, 0)
        self.run_job({**r, 'held': False}, [({**GUIDE}, 'm'), (GOOD, 'n')]); self.assertEqual(self.asked, 2)

    def test_correction_kept_for_rating_when_allowance_ends(self):
        r = self.run_job({'status': 'ready', 'rating': 80, 'concerns': [{'about': 'Highlight 1', 'issue': 'x'}]}, [({**GUIDE}, 'm'), t.UsedUp()])
        self.assertEqual((r['rating'], r['corrections']), (None, 1))

    def test_longer_message_more_points(self):
        self.assertIn('the 3-5 main', t.writing_prompt({'duration': 1800}))
        self.assertIn('the 6-9 main', t.writing_prompt({'duration': 6900}))
        self.assertNotIn('<P', t.writing_prompt({'duration': None}))

    def test_held_is_rated_but_not_published(self):
        r = self.run_job({'status': 'ready', 'held': True}, [(GOOD, 'n')])
        self.assertEqual((r['status'], r['rating']), ('ready', 95))

    def test_used_up_leaves_it_in_the_queue(self):
        r = self.run_job({'status': 'pending', 'error': 'back in the queue'}, [t.UsedUp()])
        self.assertEqual((r['status'], r['tries'], r['updated_at']), ('pending', 0, 'v1'))

    def test_draft_kept_when_allowance_ends_before_the_rating(self):
        r = self.run_job({'status': 'pending'}, [({**GUIDE}, 'm'), t.UsedUp()])
        self.assertEqual((r['status'], r['rating']), ('ready', None))

    def test_error_tries_again_tomorrow_then_fails_without_the_key(self):
        e = t.requests.ReadTimeout('timed out key=SECRET')
        r = self.run_job({'status': 'pending'}, [e])
        self.assertEqual((r['status'], r['tries'], r['error']), ('pending', 1, 'timed out key=***'))
        self.assertGreater(t.datetime.fromisoformat(r['retry_at']), t.now())
        self.run_job(r, []); self.assertEqual(self.asked, 0)
        self.assertEqual(self.run_job({'status': 'pending', 'tries': 4, 'error': 'x'}, [e])['status'], 'failed')

    OLD = {'status': 'approved', 'rating': 95, 'first_point': 'b'}

    def test_check_puts_the_scripture_on_the_highlight(self):
        items, links = [*GOOD['items']], {'H1': 'john 3:16', 'H2': 'Psalm 1'}
        r = self.run_job({'status': 'ready'}, [({**GOOD, 'links': links}, 'n')])
        self.assertEqual([h['scripture'] for h in r['guide']['highlights']], ['John 3:16', ''])  # Psalm 1 is not in the guide's list
        items[3] = {'id': 'R1', 'verdict': 'no'}
        self.assertEqual(t.with_verses(GUIDE, {'items': items, 'links': links})['highlights'][0]['scripture'], '')

    def test_published_guides_get_scriptures_and_nothing_else_changes(self):
        r = self.run_job(self.OLD, [({'items': [{'id': 'H1', 'scripture': 'John 3:16'}]}, 'n')])
        self.assertEqual((r['status'], r['rating'], self.asked), ('approved', 95, 1))
        self.assertEqual(r['guide'], {**GUIDE, 'highlights': [{'point': 'b', 'detail': 'c', 'scripture': 'John 3:16'}, {'point': 'd', 'scripture': ''}]})
        self.run_job({**self.OLD, 'linked': ''}, []); self.assertEqual(self.asked, 0)

    def test_an_error_never_unpublishes(self):
        for tries in (0, 4):
            r = self.run_job({**self.OLD, 'tries': tries}, [ValueError('x')])
            self.assertEqual((r['status'], r['tries'], r['guide']), ('approved', tries + 1, GUIDE))

    def test_outside_the_rule(self):
        r = self.run_job(None, [], title='PRAYER HOUR - DEC 1ST')
        self.assertEqual((r['status'], r['error'], self.asked), ('skipped', t.OUTSIDE, 0))

    def test_unsure_waits_until_the_team_says_yes(self):
        r = self.run_job(None, [], title='2025-07-01')
        self.assertEqual((r['status'], r['error'], self.asked), ('skipped', t.UNSURE + 'the title does not say what it is', 0))
        self.run_job(r, [], title='2025-07-01'); self.assertEqual(self.asked, 0)
        r = self.run_job({'status': 'pending'}, [({**GUIDE}, 'm'), (GOOD, 'n')], title='2025-07-01')
        self.assertEqual(r['status'], 'approved')

    def test_team_decision_is_left_alone(self):
        self.run_job({'status': 'skipped', 'error': 'Not published (team decision)'}, []); self.assertEqual(self.asked, 0)


if __name__ == '__main__':
    unittest.main()
