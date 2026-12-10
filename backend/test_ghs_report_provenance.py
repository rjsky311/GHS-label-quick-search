"""Each GHS report keeps its own statements, ECHA count and provenance.

PubChem lists a record's reports one reference after another. A report does
not always start with a Pictogram(s) entry (an ECHA report with only H codes,
a NITE revision with only H codes), so a report boundary is a change of
ReferenceNumber. Shapes below are taken from PUG View records cached on
2026-11-05: ammonia (CID 222), sodium carbonate (CID 10340).
"""

import pytest

import server as srv


@pytest.fixture(autouse=True)
def _clear_caches():
    srv.cid_cache.clear()
    srv.cid_candidates.clear()
    srv.ghs_cache.clear()
    yield
    srv.cid_cache.clear()
    srv.cid_candidates.clear()
    srv.ghs_cache.clear()


ECHA = "European Chemicals Agency (ECHA)"
NITE = "NITE-CMC"
CLP = "Regulation (EC) No 1272/2008 of the European Parliament and of the Council"


def _info(name, reference, strings=None, icons=None):
    markup = {"String": " ", "Markup": [{"Type": "Icon", "URL": f"https://x/{code}.svg"} for code in icons]} if icons else None
    values = [markup] if markup else [{"String": text} for text in strings or []]
    return {"Name": name, "ReferenceNumber": reference, "Value": {"StringWithMarkup": values}}


def _summary(reference, count):
    return _info(
        "ECHA C&L Notifications Summary",
        reference,
        [
            f"Aggregated GHS information provided per {count} reports by companies from 9 "
            "notifications to the ECHA C&L Inventory. Each notification may be associated with multiple companies."
        ],
    )


def _record(record_number, references, information):
    return {
        "Record": {
            "RecordNumber": record_number,
            "Reference": [
                {"ReferenceNumber": number, "SourceName": source, "Name": name}
                for number, source, name in references
            ],
            "Section": [
                {
                    "TOCHeading": "Safety and Hazards",
                    "Section": [
                        {
                            "TOCHeading": "Hazards Identification",
                            "Section": [{"TOCHeading": "GHS Classification", "Information": information}],
                        }
                    ],
                }
            ],
        }
    }


def _ammonia_shape():
    """ECHA's report, then a NITE revision that has H codes and no pictograms."""
    return _record(
        222,
        [(8, ECHA, "Ammonia, anhydrous (EC: 231-635-3)"), (9, NITE, "Ammonia - FY2024 (Revised classification)")],
        [
            _info("Note", 8, ["Pictograms displayed are for 99% of reports."]),
            _info("Pictogram(s)", 8, icons=["GHS04", "GHS05", "GHS06", "GHS09"]),
            _info("Signal", 8, ["Danger"]),
            _info("GHS Hazard Statements", 8, ["H280 (31%): Contains gas under pressure", "H400 (88%): Very toxic to aquatic life"]),
            _info("Precautionary Statement Codes", 8, ["P273, P391, and P501"]),
            _summary(8, 3570),
            _info("GHS Hazard Statements", 9, ["H402: Harmful to aquatic life"]),
        ],
    )


def _sodium_carbonate_shape():
    """Two ECHA reports; the second has no pictograms and its own summary."""
    return _record(
        10340,
        [
            (3, ECHA, "Sodium carbonate (EC: 207-838-8)"),
            (4, ECHA, "Carbonic acid, sodium salt (EC: 231-420-4)"),
        ],
        [
            _info("Note", 3, ["Pictograms displayed are for 87% of reports."]),
            _info("Pictogram(s)", 3, icons=["GHS07"]),
            _info("Signal", 3, ["Warning"]),
            _info("GHS Hazard Statements", 3, ["H319 (87%): Causes serious eye irritation"]),
            _summary(3, 8784),
            _info("Note", 4, ["The GHS information is for reports with hazard statements."]),
            _info("GHS Hazard Statements", 4, ["H319 (100%): Causes serious eye irritation"]),
            _summary(4, 54),
        ],
    )


def _codes(report, key="hazard_statements"):
    return [item["code"] for item in report[key]]


def test_a_report_without_pictograms_does_not_add_its_codes_to_the_report_before_it():
    reports = srv.extract_all_ghs_classifications(_ammonia_shape())

    assert [_codes(report) for report in reports] == [["H280", "H400"], ["H402"]]
    assert _codes(reports[0], "precautionary_statements") == ["P273", "P391", "P501"]
    assert reports[1]["pictograms"] == []
    assert reports[1]["precautionary_statements"] == []


def test_each_echa_summary_stays_with_its_own_report():
    reports = srv.extract_all_ghs_classifications(_sodium_carbonate_shape())

    assert [report["report_count"] for report in reports] == ["8784", "54"]
    assert "8784 reports" in reports[0]["source"]
    assert "54 reports" in reports[1]["source"]


def test_each_report_names_who_published_it_and_what_it_calls_the_substance():
    reports = srv.extract_all_ghs_classifications(_ammonia_shape())

    assert [(report["source_name"], report["report_name"]) for report in reports] == [
        (ECHA, "Ammonia, anhydrous (EC: 231-635-3)"),
        (NITE, "Ammonia - FY2024 (Revised classification)"),
    ]


def test_statement_wording_does_not_change():
    report = srv.extract_all_ghs_classifications(_ammonia_shape())[0]

    assert report["hazard_statements"][1] == {
        "code": "H400",
        "text_en": "H400 (88%): Very toxic to aquatic life",
        "text_zh": srv.H_CODE_TRANSLATIONS["H400"],
    }
    assert report["precautionary_statements"][0] == {
        "code": "P273",
        "text_en": srv.P_CODE_TEXTS_EN["P273"],
        "text_zh": srv.P_CODE_TRANSLATIONS["P273"],
    }


@pytest.mark.parametrize(
    "references",
    [
        "not a list",
        [None, "x", {"ReferenceNumber": {"nested": 1}, "SourceName": NITE}, {"ReferenceNumber": 8, "SourceName": 5, "Name": ["x"]}],
    ],
)
def test_malformed_references_leave_the_hazards_and_drop_only_the_provenance(references):
    data = _ammonia_shape()
    data["Record"]["Reference"] = references

    reports = srv.extract_all_ghs_classifications(data)

    assert [_codes(report) for report in reports] == [["H280", "H400"], ["H402"]]
    assert all(report["source_name"] is None and report["report_name"] is None for report in reports)


def test_reports_without_reference_numbers_still_split_on_pictograms():
    information = [
        _info("Pictogram(s)", None, icons=["GHS02"]),
        _info("GHS Hazard Statements", None, ["H225: Highly flammable liquid and vapor"]),
        _info("Pictogram(s)", None, icons=["GHS07"]),
        _info("GHS Hazard Statements", None, ["H319: Causes serious eye irritation"]),
    ]
    for info in information:
        del info["ReferenceNumber"]

    reports = srv.extract_all_ghs_classifications(_record(1, [], information))

    assert [_codes(report) for report in reports] == [["H225"], ["H319"]]
    assert reports[0]["source_name"] is None


def _dichloromethane_shape():
    """ECHA's report as the main classification beside an EU CLP entry and two NITE revisions."""
    return _record(
        6344,
        [
            (1, CLP, "dichloromethane; methylene chloride"),
            (2, ECHA, "Dichloromethane (EC: 200-838-9)"),
            (3, NITE, "Dichloromethane - FY2019 (Revised classification)"),
            (4, NITE, "Dichloromethane - FY2006 (New/original classication)"),
        ],
        [
            _info("Pictogram(s)", 1, icons=["GHS08"]),
            _info("Signal", 1, ["Warning"]),
            _info("GHS Hazard Statements", 1, ["H351: Suspected of causing cancer"]),
            _info("Pictogram(s)", 2, icons=["GHS07", "GHS08"]),
            _info("Signal", 2, ["Warning"]),
            _info(
                "GHS Hazard Statements",
                2,
                ["H315 (82%): Causes skin irritation", "H319 (83%): Causes serious eye irritation", "H351 (99%): Suspected of causing cancer"],
            ),
            _summary(2, 3121),
            _info("Pictogram(s)", 3, icons=["GHS07", "GHS08"]),
            _info("Signal", 3, ["Danger"]),
            _info("GHS Hazard Statements", 3, ["H350: May cause cancer", "H336: May cause drowsiness or dizziness"]),
            _info("GHS Hazard Statements", 4, ["H351: Suspected of causing cancer", "H402: Harmful to aquatic life"]),
        ],
    )


async def _search(monkeypatch, data):
    async def _cid(*_a, **_k):
        return 6344

    async def _ghs(*_a, **_k):
        return data, False, "2026-12-11T00:00:00+00:00"

    async def _names(*_a, **_k):
        return "Dichloromethane", "二氯甲烷"

    monkeypatch.setattr(srv, "get_cid_from_cas", _cid)
    monkeypatch.setattr(srv, "get_compound_name", _names)
    monkeypatch.setattr(srv, "get_ghs_classification", _ghs)
    return await srv.search_chemical("75-09-2", None)


async def test_search_result_names_the_source_of_every_classification(monkeypatch):
    result = await _search(monkeypatch, _dichloromethane_shape())

    assert [p["code"] for p in result.ghs_pictograms] == ["GHS07", "GHS08"]
    assert "3121 reports" in result.primary_source
    assert result.primary_report_count == "3121"
    assert result.primary_source_name == ECHA
    assert result.primary_report_name == "Dichloromethane (EC: 200-838-9)"
    assert [
        (report.source_name, report.report_name, report.source, report.report_count)
        for report in result.other_classifications
    ] == [
        (NITE, "Dichloromethane - FY2019 (Revised classification)", None, None),
        (CLP, "dichloromethane; methylene chloride", None, None),
        (NITE, "Dichloromethane - FY2006 (New/original classication)", None, None),
    ]


async def test_provenance_does_not_change_ranking_or_dedup(monkeypatch):
    """Two reports with the same content from different publishers still collapse into one."""
    data = _dichloromethane_shape()
    information = data["Record"]["Section"][0]["Section"][0]["Section"][0]["Information"]
    data["Record"]["Reference"].append({"ReferenceNumber": 5, "SourceName": "HSDB", "Name": "METHYLENE CHLORIDE"})
    information += [
        _info("Pictogram(s)", 5, icons=["GHS08"]),
        _info("Signal", 5, ["Warning"]),
        _info("GHS Hazard Statements", 5, ["H351: Suspected of causing cancer"]),
    ]

    result = await _search(monkeypatch, data)

    assert [report.source_name for report in result.other_classifications] == [NITE, CLP, NITE]


async def test_a_report_about_another_substance_stays_out_with_its_provenance(monkeypatch):
    data = _record(
        5234,
        [
            (97, ECHA, "product-by-process definition polyazodyestuff obtained by coupling..."),
            (52, ECHA, "Sodium chloride (EC: 231-598-3)"),
        ],
        [
            _info("Pictogram(s)", 97, icons=["GHS05"]),
            _info("GHS Hazard Statements", 97, ["H318: Causes serious eye damage"]),
            _info("Pictogram(s)", 52, icons=["GHS07"]),
            _info("GHS Hazard Statements", 52, ["H319 (10.8%): Causes serious eye irritation"]),
        ],
    )

    result = await _search(monkeypatch, data)

    assert result.primary_report_name == "Sodium chloride (EC: 231-598-3)"
    assert result.other_classifications == []


def test_a_report_is_its_reference_even_when_entries_are_not_next_to_each_other():
    """Review finding: a note or another report's entry between a report's own entries."""
    data = _record(
        1,
        [(1, ECHA, "Acid (EC: 1)"), (2, NITE, "Acid - FY2020")],
        [
            _info("Pictogram(s)", 1, icons=["GHS05"]),
            _info("Note", 2, ["A note filed under the next reference."]),
            _info("GHS Hazard Statements", 2, ["H402: Harmful to aquatic life"]),
            _info("GHS Hazard Statements", 1, ["H314: Causes severe skin burns and eye damage"]),
        ],
    )

    reports = srv.extract_all_ghs_classifications(data)

    assert [(report["report_name"], [p["code"] for p in report["pictograms"]], _codes(report)) for report in reports] == [
        ("Acid (EC: 1)", ["GHS05"], ["H314"]),
        ("Acid - FY2020", [], ["H402"]),
    ]


def test_two_pictogram_entries_of_one_reference_stay_one_report():
    data = _record(
        1,
        [(1, ECHA, "Acid (EC: 1)")],
        [
            _info("Pictogram(s)", 1, icons=["GHS05"]),
            _info("Pictogram(s)", 1, icons=["GHS06", "GHS05"]),
            _info("GHS Hazard Statements", 1, ["H314: Causes severe skin burns", "H331: Toxic if inhaled"]),
            _info("GHS Hazard Statements", 1, ["H314: Causes severe skin burns"]),
        ],
    )

    reports = srv.extract_all_ghs_classifications(data)

    assert len(reports) == 1
    assert [p["code"] for p in reports[0]["pictograms"]] == ["GHS05", "GHS06"]
    assert _codes(reports[0]) == ["H314", "H331"]


@pytest.mark.parametrize("bad", [[2], "1", True, 1.0, {"n": 1}])
def test_a_malformed_reference_number_fails_closed(bad):
    data = _ammonia_shape()
    information = data["Record"]["Section"][0]["Section"][0]["Section"][0]["Information"]
    information[-1]["ReferenceNumber"] = bad

    with pytest.raises(srv.PubChemPayloadError):
        srv.extract_all_ghs_classifications(data)


def test_entries_with_and_without_reference_numbers_fail_closed():
    data = _ammonia_shape()
    information = data["Record"]["Section"][0]["Section"][0]["Section"][0]["Information"]
    del information[-1]["ReferenceNumber"]

    with pytest.raises(srv.PubChemPayloadError):
        srv.extract_all_ghs_classifications(data)


def test_a_note_without_a_reference_number_is_still_ignored():
    data = _ammonia_shape()
    information = data["Record"]["Section"][0]["Section"][0]["Section"][0]["Information"]
    del information[0]["ReferenceNumber"]

    assert [_codes(report) for report in srv.extract_all_ghs_classifications(data)] == [["H280", "H400"], ["H402"]]


async def test_an_unencodable_source_name_is_dropped_not_a_failed_search(monkeypatch):
    import json

    data = _dichloromethane_shape()
    data["Record"]["Reference"][1]["SourceName"] = json.loads('"European Chemicals Agency \\ud800"')

    result = await _search(monkeypatch, data)

    assert result.primary_source_name is None
    assert result.primary_report_name == "Dichloromethane (EC: 200-838-9)"
    json.dumps(result.model_dump(), ensure_ascii=False).encode("utf-8")
