/**
 * Approximate yearly passengers (millions, around 2019) for the world's busier airports.
 * The game uses this to make big hubs busier than other large airports. Values are rounded estimates.
 */
export const AIRPORT_PAX: Record<string, number> = {
  ATL: 110, PEK: 100, LAX: 88, DXB: 86, HND: 85, ORD: 85, LHR: 81, PVG: 76, CDG: 76, DFW: 75, CAN: 73, AMS: 72, HKG: 71, ICN: 71,
  FRA: 71, DEN: 69, DEL: 68, SIN: 68, BKK: 65, JFK: 62, KUL: 62, MAD: 62, SFO: 58, CTU: 56, CGK: 54, SZX: 53, BCN: 53, IST: 52,
  SEA: 52, LAS: 51, MCO: 50, YYZ: 50, MEX: 50, CLT: 50, SVO: 50, TPE: 49, BOM: 49, KMG: 48, MUC: 48, MNL: 48, LGW: 47, XIY: 47,
  PHX: 46, EWR: 46, IAH: 45, SYD: 45, MIA: 45, SHA: 45, CKG: 45, NRT: 44, FCO: 43, GRU: 43, BOS: 42, JED: 42, SGN: 41, HGH: 40,
  DOH: 39, MSP: 39, FLL: 37, MEL: 37, DTW: 36, SAW: 36, BOG: 36, AYT: 35, BLR: 33, ORY: 33, PHL: 33, DUB: 33, KIX: 31, DME: 31,
  LGA: 31, ZRH: 31, VIE: 31, LIS: 31, CJU: 31, CPH: 30, PMI: 30, NKG: 30, MAN: 29, OSL: 29, MXP: 29, HAN: 29, RUH: 29, STN: 28,
  ARN: 27, WUH: 27, CSX: 27, XMN: 27, BWI: 27, BRU: 26, YVR: 26, TAO: 26, SLC: 26, ATH: 25, DUS: 25, FUK: 25, LIM: 25, SCL: 25,
  SAN: 25, CUN: 25, BER: 24, VKO: 24, TLV: 24, DPS: 24, CTS: 24, TSN: 24, BNE: 24, DCA: 24, IAD: 24, HEL: 22, AUH: 22, MAA: 22,
  CCU: 22, TPA: 22, HYD: 21, JNB: 21, OKA: 21, AKL: 21, HNL: 21, MDW: 21, AGP: 20, LED: 20, YUL: 20, PDX: 20, WAW: 19, PRG: 18,
  HKT: 18, YYC: 18, GVA: 18, LTN: 18, BNA: 18, HAM: 17, CAI: 17, PUS: 17, BSB: 17, AUS: 17, BUD: 16, MCT: 16, PTY: 16, STL: 16,
  KWI: 15, KBP: 15, OTP: 15, ALC: 15, EDI: 15, GDL: 15, LPA: 14, NCE: 14, PER: 14, GIG: 14, AEP: 14, NGO: 13, OPO: 13, BHX: 13,
  STR: 13, BGY: 13, MSY: 13, ADD: 12, CEB: 12, CGN: 12, CPT: 11, CNX: 11, LYS: 11, NAP: 11, VCE: 11, TFS: 11, EZE: 11,
  CMN: 10, DMM: 10, CMB: 10, MRS: 10, TLS: 10, CTA: 10, NBO: 9, BAH: 9, KHI: 9, BKI: 9, SJU: 9, BLQ: 9, FAO: 9, GLA: 9, BRS: 9,
  BSL: 9, LCA: 9, DAC: 8, PEN: 8, ADL: 8, VLC: 8, IBZ: 8, RIX: 8, KRK: 8, HER: 8, ALG: 8, CHC: 7, SVX: 7, OVB: 7, AER: 7,
  SOF: 7, KEF: 7, BOD: 7, SVQ: 7, GOT: 7, SKG: 7, MLA: 7, EIN: 7, LOS: 8, BEG: 6, HAJ: 6, BGO: 6, RHO: 6, TUN: 6, RAK: 6,
  // Busy airports in emerging markets (mostly domestic traffic), added in version 1.1.
  DMK: 40, CGH: 22, SUB: 21, UPG: 14, DAD: 13, AMD: 11, CNF: 11, VCP: 11, MTY: 11, KNO: 10, COK: 10, GOI: 9, PNQ: 9,
  REC: 9, SDU: 9, TIJ: 9, MDE: 9, BPN: 8, JOG: 8, POA: 8, SSA: 8, FOR: 7, CWB: 7, CXR: 7, ALA: 7, ABV: 6, LKO: 6, GAU: 6,
  JAI: 6, DUR: 6, CLO: 6, CTG: 6, DVO: 5, PLM: 4, PQC: 4, GYE: 4, TAS: 4, NQZ: 4, DAR: 3, ACC: 3, CUZ: 3, SAL: 3, EVN: 3,
  KRT: 3, YIA: 3, DSS: 2.5, ZNZ: 2, ABJ: 2, EBB: 2, LUN: 2, ILO: 2, KIN: 2, MBA: 1.5, JRO: 1, KGL: 1, HRE: 1,
  SJO: 5, HAV: 5, UIO: 5, VNO: 5, GDN: 5, NUE: 4, TRD: 4, WRO: 4, ZAG: 3, BLL: 3, TLL: 3, LEJ: 2, RTM: 2,
}
