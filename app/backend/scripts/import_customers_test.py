import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

from import_customers import build_records


class ImportCustomersTest(unittest.TestCase):
    def test_build_records_keeps_customer_name_separate_from_contact_person(self):
        records = build_records(Path('/srv/crm-system/app/data/客户清单.xls'), 'Sheet1')

        self.assertGreater(len(records), 0)
        self.assertEqual(records[0]['id'], 'A004')
        self.assertEqual(records[0]['customerName'], '哥伦比亚Oscar')
        self.assertEqual(records[0]['contactPerson'], None)
        self.assertEqual(records[0]['communicationMethod'], None)


if __name__ == '__main__':
    unittest.main()
