from zipfile import ZipFile, ZIP_STORED
import xml.etree.ElementTree as ET
import sys, re

with ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert all(i.compress_type == ZIP_STORED for i in z.infolist())
    docs = {n: ET.fromstring(z.read(n)) for n in z.namelist()}
    assert len(docs) == 7
    names = [s.get('name') for s in docs['xl/workbook.xml'].findall('.//{*}sheet')]
    assert len(set(s.lower() for s in names)) == 2
    assert all(len(s)<=31 and not re.search(r'[:\\/?*\[\]]',s) for s in names)
    first, second = [docs[f'xl/worksheets/sheet{i}.xml'] for i in (1,2)]
    ranges = [n.get('ref') for n in first.findall('.//{*}mergeCell')]
    assert ranges == ['A1:A2','B1:C1','D1:D2','A3:A4','B4:C4'], ranges
    def cell(sheet, ref):
        return sheet.find(f'.//{{*}}c[@r="{ref}"]')
    assert cell(first,'A1').get('s') == '1'
    assert cell(first,'D4').find('{*}v').text == '12.50'
    assert cell(first,'B2').find('.//{*}t').text == '一季度'
    assert cell(second,'A2').get('t') == 'inlineStr'
    assert cell(second,'A2').find('.//{*}t').text == '001234567890123'
    assert cell(second,'B2').find('.//{*}t').text == """&<>"'中文😀"""
    assert cell(second,'C2').find('.//{*}t').text == '=1+2'
    assert cell(second,'D2').get('t') == 'inlineStr'
    assert cell(second,'AA2').find('{*}v').text == '17'
    for sheet in (first,second):
        assert sheet.find('.//{*}pane').get('state')=='frozen'
        assert sheet.find('.//{*}col') is not None
    print('CRC OK, XML',len(docs),'sheets',len(names),'merges',ranges,'A2 inlineStr 001234567890123')
