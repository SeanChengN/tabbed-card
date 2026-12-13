"""Migrate the three power-view layout grids without reserializing the dashboard.

Requires PyYAML in the local validation environment. Household dashboard inputs
and outputs must stay outside tracked fixtures (use artifacts/ for local output).
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path

import yaml


def mappings(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from mappings(child)
    elif isinstance(value, list):
        for child in value:
            yield from mappings(child)


def migrate(source):
    data = yaml.safe_load(source)
    root = yaml.compose(source)
    lines = source.splitlines(keepends=True)
    offsets = [0]
    for line in lines:
        offsets.append(offsets[-1] + len(line))
    edits = []
    containers = 0

    def fields(node):
        return {key.value: (key, value) for key, value in node.value}

    def remove_pair(key, value):
        # End at the next non-whitespace token, preserving its line indentation.
        start = offsets[key.start_mark.line]
        end = value.end_mark.index
        if not source[offsets[value.end_mark.line]:end].strip():
            end = offsets[value.end_mark.line]
        else:
            end = offsets[value.end_mark.line + 1]
        edits.append((start, end, ''))

    def visit(node):
        nonlocal containers
        if isinstance(node, yaml.MappingNode):
            items = fields(node)
            if items.get('type', (None, None))[1] and items['type'][1].value == 'custom:layout-card':
                if items.get('layout_type', (None, None))[1] is None or items['layout_type'][1].value != 'custom:grid-layout':
                    raise ValueError('Unexpected layout-card type in power view')
                containers += 1
                key, kind = items['type']
                edits.append((kind.start_mark.index, kind.end_mark.index, 'custom:tabbed-card-grid'))
                for name in ['layout_type', 'layout']:
                    remove_pair(*items[name])
                cards_key, cards = items['cards']
                indent = ' ' * cards_key.start_mark.column
                edits.append((offsets[cards_key.start_mark.line], offsets[cards_key.start_mark.line],
                              f'{indent}max_columns: 2\n{indent}min_column_width: 360\n{indent}gap: 8\n'))
                for child in cards.value:
                    child_fields = fields(child)
                    if 'view_layout' not in child_fields:
                        raise ValueError('Expected a grid-area on each direct child')
                    view_key, view = child_fields['view_layout']
                    view_fields = fields(view)
                    if set(view_fields) != {'grid-area'}:
                        raise ValueError('Unexpected view_layout fields; preserve them manually')
                    area = view_fields['grid-area'][1].value
                    remove_pair(view_key, view)
                    if area == 'rangebar':
                        indent = ' ' * view_key.start_mark.column
                        edits.append((offsets[view_key.start_mark.line], offsets[view_key.start_mark.line],
                                      f'{indent}tabbed_grid:\n{indent}  span: full\n'))
                return
            for _, child in node.value:
                visit(child)
        elif isinstance(node, yaml.SequenceNode):
            for child in node.value:
                visit(child)

    views = fields(root)['views'][1]
    power = [view for view in views.value if fields(view).get('path', (None, None))[1]
             and fields(view)['path'][1].value == 'power']
    if len(power) != 1:
        raise ValueError('Expected exactly one power view')
    visit(power[0])
    if containers != 3:
        raise ValueError(f'Expected three layout grids, found {containers}')
    output = source
    for start, end, replacement in sorted(edits, reverse=True):
        output = output[:start] + replacement + output[end:]
    result = yaml.safe_load(output)

    expected = copy.deepcopy(data)
    expected_power = next(v for v in expected['views'] if v.get('path') == 'power')
    for card in list(mappings(expected_power)):
        if card.get('type') != 'custom:layout-card':
            continue
        card['type'] = 'custom:tabbed-card-grid'
        del card['layout_type'], card['layout']
        card.update(max_columns=2, min_column_width=360, gap=8)
        for child in card['cards']:
            area = child.pop('view_layout')['grid-area']
            if area == 'rangebar':
                child['tabbed_grid'] = {'span': 'full'}
    assert result == expected, 'Unexpected structural changes'

    # Verify all bytes outside the power view, then the chart invariants.
    start = offsets[power[0].start_mark.line]
    end = offsets[power[0].end_mark.line]
    assert output[:start] == source[:start]
    assert output.endswith(source[end:]) if source[end:] else True
    chart_count = lambda value: sum(c.get('type') == 'custom:apexcharts-card' for c in mappings(value))
    result_power = next(v for v in result['views'] if v.get('path') == 'power')
    assert chart_count(result) == chart_count(data) == 28
    assert chart_count(result_power) == 12
    before_sync = [c for c in mappings(next(v for v in data['views'] if v.get('path') == 'power'))
                   if c.get('group') == 'grid-phase-12h']
    after_sync = [c for c in mappings(result_power) if c.get('group') == 'grid-phase-12h']
    assert before_sync == after_sync and len(after_sync) == 3
    assert sum(c.get('follow') is True for c in after_sync) == 2
    assert sum(c.get('tabbed_grid', {}).get('span') == 'full' for c in mappings(result_power)) == 1
    return output, {'containers': containers, 'apexcharts_total': 28, 'apexcharts_power': 12,
                    'sync_group_members': 3, 'sync_follow_true': 2,
                    'full_row_children': 1, 'other_views_byte_identical': True,
                    'structure_matches_only_intended_changes': True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.input.resolve() == args.output.resolve() or args.output.exists():
        raise ValueError('Output must be a new file; never overwrite a dashboard')
    source = args.input.read_bytes().decode('utf-8')
    output, report = migrate(source)
    report['source_sha256'] = hashlib.sha256(source.encode('utf-8')).hexdigest()
    report['output_sha256'] = hashlib.sha256(output.encode('utf-8')).hexdigest()
    report_path = args.output.with_suffix('.verification.json')
    if report_path.exists():
        raise ValueError('Verification report already exists')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(output.encode('utf-8'))
    report_path.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
