"""Bouw de vliegtuigtabel voor Airline Game (xlsx + csv)."""
import csv
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

# naam, fabrikant, groep, jaar_in_lijst, productie_start, productie_eind,
# max_stoelen_economy, bereik_km, snelheid_kmh, brandstof_kg_u, baan_m, prijs_musd, opmerking
R = []
def a(*row):
    R.append(row)

G = "Jaren 30 en 40"
a("Douglas DC-3", "Douglas", G, 1937, 1936, 1945, 32, 2400, 333, 270, 1000, 0.11, "")
a("Douglas DC-4", "Douglas", G, 1939, 1942, 1947, 86, 4000, 365, 700, 1600, 0.6, "")
a("Lockheed L-049 Constellation", "Lockheed", G, 1945, 1945, 1947, 81, 5150, 500, 1050, 1800, 0.7, "")
a("Douglas DC-6", "Douglas", G, 1947, 1947, 1958, 89, 4800, 500, 1000, 1700, 0.8, "")
a("Lockheed L-749 Constellation", "Lockheed", G, 1947, 1947, 1951, 81, 6600, 525, 1100, 1800, 0.9, "")
a("Convair 240", "Convair", G, 1947, 1948, 1958, 40, 1900, 435, 550, 1300, 0.32, "")
a("Boeing 377 Stratocruiser", "Boeing", G, 1947, 1949, 1950, 112, 6750, 480, 1400, 2000, 1.5, "")

G = "Jaren 50"
a("Martin 4-0-4", "Martin", G, 1950, 1951, 1953, 52, 1600, 450, 600, 1400, 0.4, "")
a("Lockheed L-1049 Super Constellation", "Lockheed", G, 1951, 1951, 1958, 109, 6500, 530, 1450, 1900, 2.0, "")
a("Convair 340", "Convair", G, 1951, 1952, 1955, 52, 2100, 460, 600, 1400, 0.5, "")
a("Vickers Viscount", "Vickers", G, 1953, 1953, 1964, 75, 2200, 500, 650, 1600, 0.8, "")
a("Douglas DC-7", "Douglas", G, 1955, 1953, 1958, 105, 7400, 570, 1650, 1900, 1.9, "")
a("Convair 440", "Convair", G, 1955, 1956, 1958, 52, 2100, 465, 620, 1400, 0.6, "")
a("Lockheed L-1649 Starliner", "Lockheed", G, 1956, 1957, 1958, 99, 9600, 550, 1700, 2000, 2.5, "")
a("Lockheed L-188 Electra", "Lockheed", G, 1957, 1958, 1961, 98, 3500, 600, 1800, 1500, 2.3, "")
a("Fokker F-27 Fellowship", "Fokker", G, 1958, 1958, 1987, 52, 1900, 460, 550, 1200, 0.6, "")
a("Boeing 707-320B", "Boeing", G, 1959, 1962, 1979, 219, 9900, 885, 6800, 3000, 6.5, "")
a("Boeing 707-320C", "Boeing", G, 1959, 1963, 1978, 219, 9300, 885, 6800, 3000, 6.8, "")

G = "Jaren 60"
a("Douglas DC-8-30", "Douglas", G, 1960, 1960, 1961, 179, 9200, 870, 6500, 3000, 5.5, "")
a("Douglas DC-8-40", "Douglas", G, 1961, 1960, 1962, 179, 9300, 870, 6300, 2900, 5.6, "")
a("Douglas DC-8-50", "Douglas", G, 1961, 1961, 1968, 189, 9600, 870, 6000, 2800, 6.0, "")
a("Boeing 727-100", "Boeing", G, 1964, 1963, 1972, 131, 4200, 960, 4400, 2200, 4.5, "")
a("Douglas DC-9-10", "Douglas", G, 1965, 1965, 1968, 90, 2400, 900, 2600, 1800, 3.2, "")
a("BAC 1-11", "BAC", G, 1965, 1965, 1982, 89, 2500, 870, 2400, 2000, 3.0, "Serie 500 had tot 119 stoelen")
a("Boeing 727-200", "Boeing", G, 1967, 1967, 1984, 189, 4000, 950, 4900, 2600, 5.0, "")
a("Douglas DC-8-61", "Douglas", G, 1967, 1967, 1972, 259, 6000, 870, 7500, 3000, 8.0, "")
a("Douglas DC-8-62", "Douglas", G, 1967, 1967, 1972, 189, 9600, 870, 6600, 3000, 8.5, "")
a("Douglas DC-8-63", "Douglas", G, 1967, 1967, 1972, 259, 7200, 870, 7800, 3200, 9.0, "")
a("Douglas DC-9-20", "Douglas", G, 1967, 1968, 1969, 90, 3000, 900, 2600, 1500, 3.4, "")
a("Douglas DC-9-30", "Douglas", G, 1967, 1967, 1982, 115, 2800, 900, 2900, 1900, 3.8, "")
a("Boeing 737-200", "Boeing", G, 1968, 1968, 1988, 130, 3700, 780, 2900, 1900, 4.0, "")
a("Douglas DC-9-40", "Douglas", G, 1968, 1968, 1979, 125, 2900, 900, 3000, 2100, 4.2, "")
a("Fokker F-28 Mk1000", "Fokker", G, 1969, 1969, 1987, 65, 2100, 840, 1900, 1600, 3.0, "")

G = "Jaren 70"
a("Boeing 747-100", "Boeing", G, 1970, 1970, 1986, 550, 9800, 900, 13000, 3200, 24, "")
a("Fairchild Metro 3", "Fairchild", G, 1970, 1981, 1991, 19, 2000, 500, 250, 1100, 1.5, "Metro III kwam pas in 1981; eerdere Metro vanaf 1970")
a("Boeing 747-200B", "Boeing", G, 1971, 1971, 1991, 550, 12700, 910, 13500, 3300, 30, "")
a("Boeing 747-200C", "Boeing", G, 1971, 1974, 1988, 550, 12000, 910, 13500, 3300, 32, "")
a("Douglas DC-10-10", "McDonnell Douglas", G, 1971, 1971, 1982, 380, 6500, 900, 8000, 2700, 16, "")
a("Fokker F-28 Mk2000", "Fokker", G, 1971, 1971, 1987, 79, 1700, 840, 2000, 1600, 3.3, "")
a("Douglas DC-10-30", "McDonnell Douglas", G, 1972, 1972, 1988, 380, 10000, 900, 9000, 3200, 20, "")
a("Douglas DC-10-40", "McDonnell Douglas", G, 1972, 1973, 1983, 380, 9300, 900, 9000, 3200, 20, "")
a("Lockheed L-1011-1", "Lockheed", G, 1972, 1972, 1983, 400, 5700, 890, 7600, 2500, 20, "")
a("Airbus A300B2", "Airbus", G, 1974, 1974, 1984, 345, 3400, 870, 6000, 2000, 16, "")
a("Airbus A300B4", "Airbus", G, 1974, 1975, 1984, 345, 5400, 870, 6200, 2400, 18, "")
a("Douglas DC-9-50", "McDonnell Douglas", G, 1975, 1975, 1981, 139, 3000, 900, 3200, 2200, 6.0, "")
a("Bombardier Shorts 330", "Shorts", G, 1976, 1976, 1992, 30, 1100, 350, 200, 1100, 2.0, "")
a("Fokker F-28 Mk3000", "Fokker", G, 1976, 1977, 1987, 65, 2700, 840, 1900, 1600, 5.0, "")
a("Fokker F-28 Mk4000", "Fokker", G, 1976, 1976, 1987, 85, 1900, 840, 2100, 1600, 5.5, "")
a("Concorde", "Aerospatiale/BAC", G, 1976, 1966, 1979, 128, 7200, 2160, 20500, 3600, 46, "Supersonisch, maar 20 gebouwd")
a("Lockheed L-1011-200", "Lockheed", G, 1978, 1977, 1983, 400, 6800, 890, 7800, 2600, 24, "")
a("Douglas DC-10-15", "McDonnell Douglas", G, 1979, 1981, 1983, 380, 7000, 900, 8200, 2400, 25, "Gemaakt voor hete, hoge vliegvelden")
a("Lockheed L-1011-500", "Lockheed", G, 1979, 1979, 1983, 330, 9900, 900, 7500, 2800, 30, "")

G = "Jaren 80"
a("Boeing 737-300", "Boeing", G, 1981, 1984, 1999, 149, 4200, 800, 2500, 2000, 24, "")
a("McDonnell Douglas MD-81", "McDonnell Douglas", G, 1981, 1980, 1993, 172, 2900, 810, 3000, 2200, 22, "")
a("Bombardier Shorts 360", "Shorts", G, 1981, 1982, 1991, 39, 1200, 390, 250, 1300, 3.5, "")
a("Fairchild Metro 23", "Fairchild", G, 1981, 1990, 2001, 19, 2000, 500, 260, 1100, 3.5, "")
a("Douglas DC-8-72", "McDonnell Douglas", G, 1981, 1982, 1986, 189, 11000, 870, 5600, 2800, 20, "Omgebouwde DC-8-62 met nieuwe motoren")
a("Douglas DC-8-73", "McDonnell Douglas", G, 1981, 1982, 1986, 259, 8900, 870, 6800, 2900, 22, "Omgebouwde DC-8-63 met nieuwe motoren")
a("Boeing 767-200", "Boeing", G, 1982, 1982, 1994, 290, 7300, 850, 4800, 1900, 45, "")
a("McDonnell Douglas MD-82", "McDonnell Douglas", G, 1982, 1981, 1999, 172, 3800, 810, 3000, 2300, 24, "")
a("BAE Systems J-31", "BAe", G, 1982, 1982, 1993, 19, 1200, 430, 200, 1100, 2.5, "Jetstream 31")
a("Airbus A310-200", "Airbus", G, 1983, 1983, 1998, 280, 6800, 850, 5500, 1900, 40, "")
a("Boeing 747-300", "Boeing", G, 1983, 1983, 1990, 624, 11700, 910, 13000, 3200, 85, "")
a("Boeing 757-200", "Boeing", G, 1983, 1983, 2004, 239, 7200, 850, 3500, 2000, 40, "")
a("McDonnell Douglas MD-83", "McDonnell Douglas", G, 1983, 1985, 1999, 172, 4600, 810, 3100, 2500, 28, "")
a("BAE Systems BAe-146-100", "BAe", G, 1983, 1983, 1993, 94, 2900, 750, 1700, 1200, 15, "")
a("BAE Systems BAe-146-200", "BAe", G, 1983, 1983, 1993, 112, 2700, 750, 1800, 1400, 18, "")
a("Airbus A300-600", "Airbus", G, 1984, 1984, 2007, 361, 6200, 850, 6300, 2300, 55, "")
a("Airbus A300-600R", "Airbus", G, 1984, 1988, 2007, 361, 7500, 850, 6300, 2400, 60, "")
a("Boeing 767-200ER", "Boeing", G, 1984, 1984, 1997, 290, 12200, 850, 4900, 2500, 55, "")
a("Bombardier Q100", "De Havilland Canada", G, 1984, 1984, 2005, 39, 1900, 450, 450, 950, 7, "Dash 8-100")
a("Saab SF-340", "Saab", G, 1984, 1984, 1999, 37, 1700, 520, 450, 1300, 7, "")
a("Airbus A310-300", "Airbus", G, 1985, 1985, 1998, 280, 9500, 850, 5600, 2300, 50, "")
a("Embraer EMB-120", "Embraer", G, 1985, 1985, 2001, 30, 1700, 550, 400, 1400, 5.5, "")
a("ATR 42-300", "ATR", G, 1985, 1985, 1996, 50, 1600, 490, 550, 1100, 8, "")
a("Raytheon Beech 1900C", "Beechcraft", G, 1985, 1984, 1991, 19, 1300, 470, 300, 1100, 3, "")
a("Fokker F-50", "Fokker", G, 1985, 1987, 1997, 58, 2000, 520, 600, 1350, 12, "")
a("Boeing 767-300", "Boeing", G, 1986, 1986, 2000, 351, 7900, 850, 5600, 2700, 60, "")
a("Boeing 767-300ER", "Boeing", G, 1986, 1988, None, 351, 11000, 850, 5600, 2700, 70, "Vracht-versie nog in productie")
a("McDonnell Douglas MD-87", "McDonnell Douglas", G, 1987, 1987, 1992, 139, 4400, 810, 2800, 2000, 25, "")
a("BAE Systems BAe-146-300", "BAe", G, 1987, 1988, 1993, 128, 2500, 750, 1900, 1550, 22, "")
a("Airbus A320-200", "Airbus", G, 1988, 1988, None, 180, 6100, 840, 2500, 2100, 32, "Latere versies tot 186 stoelen")
a("Boeing 737-400", "Boeing", G, 1988, 1988, 2000, 188, 4000, 800, 2700, 2500, 32, "")
a("McDonnell Douglas MD-88", "McDonnell Douglas", G, 1988, 1987, 1997, 172, 4300, 810, 3000, 2400, 30, "")
a("BAE Systems ATP", "BAe", G, 1988, 1988, 1996, 72, 1800, 440, 700, 1400, 12, "")
a("BAE Systems J-31EP", "BAe", G, 1988, 1988, 1993, 19, 1300, 450, 210, 1100, 3, "Jetstream 31 Super")
a("Fokker F 100", "Fokker", G, 1988, 1988, 1997, 122, 3100, 840, 2300, 1800, 25, "")
a("Boeing 747-400", "Boeing", G, 1989, 1989, 2009, 660, 13450, 913, 11000, 3000, 130, "")
a("Bombardier Q300", "De Havilland Canada", G, 1989, 1989, 2009, 56, 1700, 520, 600, 1100, 12, "Dash 8-300")
a("ATR 72-200", "ATR", G, 1989, 1989, 1997, 74, 1300, 510, 650, 1300, 12, "")

G = "Jaren 90"
a("Boeing 737-500", "Boeing", G, 1990, 1990, 1999, 140, 4400, 800, 2400, 1800, 30, "")
a("Boeing 747-400D", "Boeing", G, 1990, 1991, 1995, 568, 3500, 913, 10500, 2700, 130, "Alleen voor korte binnenlandse vluchten (Japan)")
a("McDonnell Douglas MD-11", "McDonnell Douglas", G, 1990, 1990, 2000, 410, 12600, 900, 8000, 3100, 100, "")
a("Raytheon Beech 1900D", "Beechcraft", G, 1991, 1991, 2002, 19, 1100, 520, 320, 1100, 4.5, "")
a("BAE Systems J-41", "BAe", G, 1992, 1992, 1997, 30, 1400, 540, 400, 1500, 7, "")
a("Bombardier CRJ-200", "Bombardier", G, 1992, 1992, 2006, 50, 1900, 830, 1300, 1700, 20, "")
a("Airbus A340-200", "Airbus", G, 1993, 1993, 1998, 420, 13800, 870, 7000, 2800, 100, "")
a("Airbus A340-300", "Airbus", G, 1993, 1993, 2011, 440, 13500, 870, 7000, 3000, 110, "")
a("Airbus A330-300", "Airbus", G, 1993, 1993, None, 440, 11300, 870, 5700, 2700, 100, "")
a("BAE Systems Avro RJ70", "BAe", G, 1993, 1993, 2001, 94, 2900, 750, 1700, 1200, 18, "")
a("BAE Systems Avro RJ85", "BAe", G, 1993, 1993, 2001, 112, 2600, 750, 1800, 1300, 22, "")
a("BAE Systems Avro RJ100", "BAe", G, 1993, 1993, 2001, 128, 2500, 750, 1900, 1500, 25, "")
a("Bombardier CRJ-200ER", "Bombardier", G, 1993, 1993, 2006, 50, 3000, 830, 1300, 1800, 21, "")
a("Bombardier CRJ-200LR", "Bombardier", G, 1993, 1993, 2006, 50, 3700, 830, 1300, 1900, 22, "")
a("Fairchild Dornier 328", "Dornier", G, 1993, 1993, 2000, 33, 1300, 620, 400, 1100, 9, "")
a("Airbus A321-100", "Airbus", G, 1994, 1994, 1997, 220, 4300, 840, 2900, 2200, 45, "")
a("Saab 2000", "Saab", G, 1994, 1994, 1999, 58, 2900, 665, 700, 1300, 15, "")
a("Fokker F 70", "Fokker", G, 1994, 1994, 1997, 85, 3400, 840, 2100, 1300, 22, "")
a("Boeing 777-200", "Boeing", G, 1995, 1995, 2007, 550, 9700, 905, 6800, 2500, 135, "")
a("McDonnell Douglas MD-90-30ER", "McDonnell Douglas", G, 1995, 1995, 2000, 172, 4400, 810, 3000, 2200, 35, "")
a("McDonnell Douglas MD-90-50", "McDonnell Douglas", G, 1995, None, None, 172, 5500, 810, 3000, 2300, 38, "Nooit gebouwd (alleen op papier); waarden geschat")
a("Bombardier Q200", "De Havilland Canada", G, 1995, 1995, 2009, 39, 1800, 535, 500, 1000, 10, "Dash 8-200")
a("ATR 42-500", "ATR", G, 1995, 1995, 2012, 50, 1500, 550, 550, 1200, 14, "")
a("Airbus A319-100", "Airbus", G, 1996, 1996, None, 160, 6800, 840, 2400, 1900, 40, "")
a("Airbus A321-200", "Airbus", G, 1996, 1997, None, 220, 5900, 840, 2900, 2200, 55, "")
a("Embraer ERJ-145ER", "Embraer", G, 1996, 1996, 2020, 50, 2000, 830, 1200, 1500, 15, "")
a("Boeing 777-200ER", "Boeing", G, 1997, 1997, 2013, 550, 13000, 905, 7200, 3000, 150, "")
a("ATR 72-500", "ATR", G, 1997, 1997, 2011, 74, 1500, 510, 700, 1300, 17, "")
a("Airbus A330-200", "Airbus", G, 1998, 1998, None, 406, 13400, 870, 5600, 2500, 120, "")
a("Boeing 737-800", "Boeing", G, 1998, 1998, 2020, 189, 5400, 840, 2600, 2300, 55, "")
a("Boeing 777-300", "Boeing", G, 1998, 1998, 2006, 550, 11100, 905, 7800, 3000, 170, "")
a("Embraer ERJ-145LR", "Embraer", G, 1998, 1998, 2020, 50, 2900, 830, 1250, 1700, 17, "")
a("Boeing 757-300", "Boeing", G, 1999, 1999, 2004, 295, 6300, 850, 3800, 2400, 65, "")
a("Boeing 717-200", "Boeing", G, 1999, 1999, 2006, 134, 2600, 810, 2200, 1800, 32, "")
a("Bombardier Q400", "De Havilland Canada", G, 1999, 2000, 2022, 90, 2000, 667, 1000, 1400, 25, "")
a("Fairchild Dornier 328 JET", "Dornier", G, 1999, 1999, 2002, 33, 1700, 750, 700, 1400, 12, "")
a("Embraer ERJ-135ER", "Embraer", G, 1999, 1999, 2020, 37, 2300, 830, 1050, 1600, 14, "")
a("Embraer ERJ-135LR", "Embraer", G, 1999, 1999, 2020, 37, 3200, 830, 1050, 1750, 15, "")

G = "Vanaf 2000"
a("Boeing 737-900", "Boeing", G, 2000, 2001, 2005, 189, 5000, 840, 2650, 2500, 60, "")
a("Boeing 767-400ER", "Boeing", G, 2001, 2000, 2009, 375, 10400, 850, 6000, 3300, 120, "")
a("Bombardier CRJ-700", "Bombardier", G, 2001, 2001, 2020, 78, 2600, 830, 1600, 1700, 28, "")
a("Embraer ERJ-140ER", "Embraer", G, 2001, 2001, 2003, 44, 2300, 830, 1100, 1600, 15, "")
a("Embraer ERJ-140LR", "Embraer", G, 2001, 2001, 2003, 44, 3000, 830, 1100, 1700, 16, "")
a("Airbus A340-600", "Airbus", G, 2002, 2002, 2011, 475, 14400, 870, 8500, 3100, 210, "")
a("Boeing 747-400ER", "Boeing", G, 2002, 2002, 2009, 660, 14200, 913, 11500, 3100, 230, "")
a("Embraer EMB 170 STD", "Embraer", G, 2002, 2004, None, 80, 3300, 830, 1500, 1600, 30, "")
a("Airbus A318", "Airbus", G, 2003, 2003, 2013, 132, 5700, 830, 2200, 1400, 50, "")
a("Airbus A340-500", "Airbus", G, 2003, 2003, 2011, 375, 16700, 870, 8000, 3100, 200, "")
a("Boeing 777-300ER", "Boeing", G, 2004, 2004, None, 550, 13600, 905, 7500, 3100, 250, "")
a("Embraer EMB 195 STD", "Embraer", G, 2005, 2006, None, 124, 3400, 830, 2000, 2000, 40, "")
a("Boeing 777-200LR", "Boeing", G, 2006, 2006, None, 440, 15800, 905, 7500, 3000, 260, "")
a("Bombardier CRJ-900ER", "Bombardier", G, 2006, 2006, 2020, 90, 2900, 830, 1800, 1800, 35, "")
a("Airbus A380", "Airbus", G, 2007, 2007, 2021, 853, 14800, 900, 12000, 3000, 330, "")
a("Boeing 787-8", "Boeing", G, 2011, 2011, None, 381, 13600, 903, 5000, 2600, 200, "")
a("Boeing 747-8I", "Boeing", G, 2012, 2012, 2017, 605, 14300, 917, 10500, 3100, 350, "")
a("Boeing 787-9", "Boeing", G, 2014, 2014, None, 420, 14000, 903, 5500, 2800, 250, "")
a("Airbus A350-900", "Airbus", G, 2015, 2015, None, 440, 15000, 903, 5800, 2600, 300, "")
a("Airbus A320neo", "Airbus", G, 2016, 2016, None, 194, 6300, 840, 2100, 2000, 100, "")
a("Airbus A220-300 (CS300)", "Airbus", G, 2016, 2016, None, 160, 6300, 830, 1700, 1900, 90, "")
a("Boeing 737 MAX 8", "Boeing", G, 2017, 2017, None, 210, 6500, 840, 2100, 2500, 115, "")
a("Airbus A350-1000", "Airbus", G, 2018, 2018, None, 480, 16100, 903, 6800, 2900, 360, "")
a("Airbus A330neo", "Airbus", G, 2018, 2018, None, 460, 13300, 870, 5200, 2800, 290, "A330-900")

G = "Aanvulling 2000+"
a("Boeing 737-600", "Boeing", G, 1998, 1998, 2006, 132, 5900, 840, 2300, 1800, 45, "")
a("Boeing 737-700", "Boeing", G, 1998, 1998, 2019, 149, 6300, 840, 2400, 1900, 50, "")
a("Embraer ERJ-145XR", "Embraer", G, 2002, 2002, 2020, 50, 3700, 850, 1250, 1900, 20, "")
a("Embraer EMB 170 LR", "Embraer", G, 2002, 2004, None, 80, 3900, 830, 1500, 1700, 31, "")
a("Embraer EMB 175 STD / LR", "Embraer", G, 2004, 2005, None, 88, 3700, 830, 1600, 1800, 33, "")
a("Bombardier CRJ-705", "Bombardier", G, 2005, 2005, 2020, 75, 3000, 830, 1800, 1800, 34, "Beperkt tot 75 stoelen")
a("Bombardier CRJ-900", "Bombardier", G, 2005, 2003, 2020, 90, 2800, 830, 1800, 1800, 34, "")
a("Embraer EMB 190 STD / LR", "Embraer", G, 2005, 2005, None, 114, 4000, 830, 1900, 2000, 38, "")
a("Embraer EMB 195 LR", "Embraer", G, 2005, 2006, None, 124, 3900, 830, 2000, 2100, 41, "")
a("Boeing 737-700ER", "Boeing", G, 2007, 2007, 2019, 149, 10200, 840, 2500, 2300, 60, "")
a("Boeing 737-900ER", "Boeing", G, 2007, 2007, 2019, 220, 5500, 840, 2700, 2500, 70, "")
a("Airbus A319neo", "Airbus", G, 2017, 2019, None, 160, 6900, 840, 1900, 1900, 95, "")
a("Airbus A321neo", "Airbus", G, 2017, 2017, None, 244, 6500, 840, 2400, 2200, 115, "")
a("Airbus A321LR", "Airbus", G, 2018, 2018, None, 240, 7400, 840, 2400, 2300, 120, "")
a("Boeing 787-10", "Boeing", G, 2018, 2018, None, 440, 11900, 903, 6000, 2800, 300, "")
a("Embraer E190-E2", "Embraer", G, 2018, 2018, None, 114, 5300, 830, 1700, 1700, 60, "")
a("Embraer E195-E2", "Embraer", G, 2019, 2019, None, 146, 4800, 830, 2000, 2000, 65, "")

G = "Klassiekers (aanvulling)"
a("Vickers VC.1 Viking", "Vickers", G, 1946, 1946, 1949, 36, 1300, 340, 400, 1100, 0.15, "")
a("Airspeed Ambassador", "Airspeed", G, 1951, 1952, 1953, 60, 1900, 440, 650, 1400, 0.4, "")
a("Bristol Britannia", "Bristol", G, 1957, 1957, 1960, 139, 6900, 575, 2000, 2200, 3.0, "")
a("Boeing 707-120", "Boeing", G, 1958, 1958, 1960, 179, 6800, 870, 7500, 3200, 5.0, "")
a("Sud Aviation Caravelle", "Sud Aviation", G, 1959, 1959, 1972, 99, 1700, 800, 2600, 1800, 2.5, "Latere versies tot 140 stoelen")
a("Douglas DC-8-20", "Douglas", G, 1960, 1960, 1960, 179, 7400, 870, 7400, 3200, 5.5, "")
a("Canadair CL-44", "Canadair", G, 1961, 1961, 1965, 189, 5600, 620, 2600, 2200, 4.0, "")
a("Tupolev Tu-114", "Tupolev", G, 1961, 1961, 1965, 220, 8900, 770, 6000, 2500, 5.0, "")
a("Hawker Siddeley Trident", "Hawker Siddeley", G, 1964, 1964, 1978, 149, 3900, 940, 4200, 2300, 5.0, "Trident 3B (1971) tot 180 stoelen")

G = "Russisch / Sovjet"
a("Ilyushin Il-12", "Ilyushin", G, 1947, 1947, 1949, 32, 3000, 350, 450, 1200, 0.3, "")
a("Ilyushin Il-14", "Ilyushin", G, 1954, 1954, 1958, 36, 1500, 350, 400, 1100, 0.35, "")
a("Tupolev Tu-104", "Tupolev", G, 1956, 1956, 1960, 100, 2750, 800, 5500, 2200, 2.5, "")
a("Antonov An-10", "Antonov", G, 1959, 1959, 1960, 100, 2000, 630, 2000, 1500, 1.5, "")
a("Ilyushin Il-18", "Ilyushin", G, 1959, 1959, 1985, 120, 4800, 650, 2200, 1500, 2.0, "")
a("Antonov An-24", "Antonov", G, 1962, 1962, 1979, 52, 1400, 450, 600, 1400, 0.6, "")
a("Ilyushin Il-62", "Ilyushin", G, 1967, 1967, 1995, 186, 7800, 850, 7000, 3300, 8, "")
a("Tupolev Tu-134", "Tupolev", G, 1967, 1967, 1989, 84, 2000, 850, 2800, 2200, 4, "")
a("Yakovlev Yak-40", "Yakovlev", G, 1968, 1968, 1981, 32, 1450, 550, 1100, 900, 1.5, "")
a("Tupolev Tu-154", "Tupolev", G, 1972, 1972, 1984, 180, 3300, 900, 5500, 2400, 10, "")
a("Ilyushin Il-62M", "Ilyushin", G, 1974, 1974, 1995, 198, 10000, 850, 7000, 3300, 12, "")
a("Tupolev Tu-144", "Tupolev", G, 1975, 1968, 1983, 140, 6500, 2300, 25000, 3000, 50, "Supersonisch, maar 1977-1978 met passagiers")
a("Ilyushin Il-86", "Ilyushin", G, 1980, 1980, 1997, 350, 3600, 900, 10000, 2600, 40, "")
a("Yakovlev Yak-42", "Yakovlev", G, 1980, 1980, 2003, 120, 2000, 750, 2200, 1800, 10, "")
a("Tupolev Tu-154M", "Tupolev", G, 1984, 1984, 2013, 180, 3900, 900, 5000, 2300, 15, "")
a("Ilyushin Il-96-300", "Ilyushin", G, 1992, 1992, None, 300, 11000, 870, 7500, 2600, 60, "")
a("Tupolev Tu-204", "Tupolev", G, 1996, 1996, None, 214, 4300, 830, 3200, 2400, 40, "")
a("Tupolev Tu-214", "Tupolev", G, 2001, 2001, None, 210, 6500, 830, 3300, 2400, 45, "")
a("Antonov An-148", "Antonov", G, 2009, 2009, 2015, 85, 3500, 820, 1600, 1900, 30, "")
a("Sukhoi Superjet 100", "Sukhoi", G, 2011, 2011, None, 108, 3000, 830, 1700, 1700, 35, "")

G = "Chinees"
a("Xian Y-7", "Xian", G, 1984, 1984, 2000, 52, 1500, 450, 600, 1400, 3, "Licentieversie An-24")
a("Xian MA60", "Xian", G, 2000, 2000, None, 60, 1600, 450, 600, 1300, 10, "")
a("Comac ARJ21 (C909)", "Comac", G, 2016, 2016, None, 90, 2200, 830, 1900, 1700, 30, "")
a("Comac C919", "Comac", G, 2023, 2023, None, 192, 4100, 830, 2400, 2200, 100, "")

G = "Aanvulling (voorstel Claude)"
a("de Havilland Comet 4", "de Havilland", G, 1958, 1958, 1964, 81, 5200, 800, 5500, 2000, 4.0, "")
a("Boeing 720", "Boeing", G, 1960, 1959, 1967, 156, 6700, 880, 6000, 2400, 4.5, "")
a("Convair 880", "Convair", G, 1960, 1959, 1962, 130, 4800, 880, 6000, 2600, 4.7, "")
a("Convair 990", "Convair", G, 1962, 1961, 1963, 149, 6100, 900, 6500, 2800, 5.5, "")
a("Hawker Siddeley HS 748", "Hawker Siddeley", G, 1962, 1961, 1988, 48, 1700, 450, 600, 1200, 1.0, "")
a("Vickers VC10", "Vickers", G, 1964, 1962, 1970, 151, 9400, 885, 7500, 2500, 7.0, "Super VC10 tot 174 stoelen")
a("NAMC YS-11", "NAMC", G, 1965, 1964, 1974, 64, 1100, 470, 700, 1200, 1.3, "Japans")
a("de Havilland Canada DHC-6 Twin Otter", "De Havilland Canada", G, 1966, 1965, 1988, 19, 1400, 300, 250, 400, 0.3, "Na 2010 opnieuw gebouwd door Viking")
a("Boeing 737-100", "Boeing", G, 1968, 1967, 1969, 124, 2800, 780, 2700, 1800, 3.5, "")
a("Boeing 747SP", "Boeing", G, 1976, 1976, 1989, 400, 12300, 900, 11000, 2800, 40, "")
a("de Havilland Canada Dash 7", "De Havilland Canada", G, 1978, 1975, 1988, 50, 1300, 430, 650, 700, 6, "Kan op heel korte banen landen")
a("Bombardier CRJ-1000", "Bombardier", G, 2010, 2010, 2020, 104, 3000, 830, 1900, 2100, 45, "")
a("ATR 72-600", "ATR", G, 2011, 2011, None, 78, 1500, 510, 650, 1300, 26, "")
a("Airbus A220-100 (CS100)", "Airbus", G, 2016, 2016, None, 135, 6300, 830, 1600, 1500, 80, "")
a("Boeing 737 MAX 9", "Boeing", G, 2018, 2018, None, 220, 6500, 840, 2300, 2700, 125, "")
a("Airbus A321XLR", "Airbus", G, 2024, 2024, None, 244, 8700, 840, 2400, 2400, 140, "")

HEAD = ["Type", "Fabrikant", "Groep", "Beschikbaar in spel vanaf", "Productie start", "Productie eind",
        "Max stoelen (alles economy)", "Bereik (km)", "Kruissnelheid (km/u)", "Brandstof (kg per uur)",
        "Startbaan nodig (m)", "Nieuwprijs (mln USD, prijsniveau van toen)", "Onderhoud (USD per vlieguur, spelschatting)", "Opmerking"]

def maint(price, seats):
    # Spelschatting: deels prijs, deels grootte. Wordt gebalanceerd in stap 2.
    return int(round(price * 1e6 * 0.00003 + seats * 4, -1))

rows = []
for r in R:
    name, maker, grp, yr, ps, pe, seats, rng, spd, fuel, rwy, price, note = r
    rows.append([name, maker, grp, yr, ps if ps else "", pe if pe else ("nog in productie" if ps else ""),
                 seats, rng, spd, fuel, rwy, price, maint(price, seats), note])

out = sys.argv[1]
if len(sys.argv) > 2 and sys.argv[2] == "--json":
    import json
    data = []
    for r in R:
        name, maker, grp, yr, ps, pe, seats, rng, spd, fuel, rwy, price, note = r
        data.append({"id": name.lower().replace(" ", "-").replace("/", "-").replace("(", "").replace(")", "").replace(".", ""),
                     "name": name, "maker": maker, "group": grp, "from": yr, "until": pe,
                     "seats": seats, "range": rng, "speed": spd, "fuel": fuel, "runway": rwy,
                     "price": price, "maint": maint(price, seats), "note": note})
    sys.path.insert(0, __file__.rsplit("/", 1)[0])
    from cargo_data import D, FREIGHTERS, CONVERSIONS
    for d in data:
        oew, mtow, hold, _src = D[d["name"]]
        d.update({"oew": oew, "mtow": mtow, "hold": hold})
        if d["name"] in CONVERSIONS:
            pl, vol, cost, days, since = CONVERSIONS[d["name"]]
            d["convert"] = {"payload": pl, "volume": vol, "cost": cost, "days": days, "from": since}
    for (name, maker, yr, until, pl, vol, rng, spd, fuel, rwy, price, mtow, note) in FREIGHTERS:
        data.append({"id": name.lower().replace(" ", "-").replace("/", "-").replace("(", "").replace(")", "").replace(".", ""),
                     "name": name, "maker": maker, "group": "Vracht", "from": yr, "until": until,
                     "seats": 0, "range": rng, "speed": spd, "fuel": fuel, "runway": rwy,
                     "price": price, "maint": maint(price, pl // 100), "note": note,
                     "freighter": True, "payload": pl, "volume": vol, "mtow": mtow, "oew": 0, "hold": 0})
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(len(data), "types ->", out)
    sys.exit(0)
with open(out + ".csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(HEAD)
    w.writerows(rows)

wb = Workbook()
ws = wb.active
ws.title = "Vliegtuigen"
ws.append(HEAD)
for row in rows:
    ws.append(row)
hf = PatternFill("solid", fgColor="1F3A5F")
for c in ws[1]:
    c.font = Font(bold=True, color="FFFFFF")
    c.fill = hf
    c.alignment = Alignment(wrap_text=True, vertical="top")
ws.row_dimensions[1].height = 45
widths = [34, 20, 22, 12, 11, 14, 12, 10, 11, 12, 12, 14, 14, 44]
for i, wdt in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = wdt
ws.freeze_panes = "B2"
ws.auto_filter.ref = ws.dimensions

info = wb.create_sheet("Uitleg")
for line in [
    ["Uitleg bij de vliegtuigtabel"],
    [],
    ["Waarden zijn benaderingen op basis van openbare specificaties, voor gebruik in het spel."],
    ["Max stoelen = maximaal toegestaan aantal in volledige economy (hoge dichtheid)."],
    ["Bereik = typisch bereik met volle cabine. Brandstof = gemiddeld verbruik tijdens de vlucht."],
    ["Nieuwprijs = lijstprijs rond introductie, in dollars van dat moment. Het spel corrigeert voor inflatie."],
    ["Onderhoud = spelschatting, wordt afgesteld tijdens het testen in stap 2."],
    ["'Beschikbaar in spel vanaf' komt uit Nikay's lijst; 'Productie start/eind' is het echte bouwjaar."],
]:
    info.append(line)
info.column_dimensions["A"].width = 100
info["A1"].font = Font(bold=True, size=14)

wb.save(out + ".xlsx")
print(len(rows), "types")
