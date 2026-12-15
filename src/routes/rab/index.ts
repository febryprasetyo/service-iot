import * as express from 'express';
import { JwtMiddleware } from '../../middlewares/jwtMiddleware';
import RabCtl from '../../controllers/RabController';

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: RAB
 *   description: Rencana Anggaran Biaya (budget plan). Workflow draft -> submitted -> approved / rejected.
 */

/**
 * @swagger
 * /rab/master-items:
 *   get:
 *     summary: List katalog harga satuan (query search, category, active=true)
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *   post:
 *     summary: Buat master item (Admin)
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, category, unit, unit_price]
 *             properties:
 *               code: { type: string }
 *               name: { type: string }
 *               category: { type: string, enum: [material, jasa, transport, lainnya] }
 *               unit: { type: string }
 *               unit_price: { type: number }
 *               description: { type: string }
 *               is_active: { type: boolean }
 * /rab/master-items/{id}:
 *   put:
 *     summary: Ubah master item (Admin)
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *   delete:
 *     summary: Hapus master item; jika sudah dipakai, dinonaktifkan (Admin)
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 */
router.get('/master-items', JwtMiddleware('adm:eng'), (req, res) => RabCtl.listMasterItems(req, res));
router.post('/master-items', JwtMiddleware('adm'), (req, res) => RabCtl.createMasterItem(req, res));
router.put('/master-items/:id', JwtMiddleware('adm'), (req, res) => RabCtl.updateMasterItem(req, res));
router.delete('/master-items/:id', JwtMiddleware('adm'), (req, res) => RabCtl.deleteMasterItem(req, res));

/**
 * @swagger
 * /rab:
 *   get:
 *     summary: List RAB (query limit, offset, status, search). Engineering hanya melihat RAB miliknya.
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *   post:
 *     summary: Buat RAB (status draft). Total dihitung server.
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, work_type, rab_date, items]
 *             properties:
 *               title: { type: string }
 *               work_type: { type: string, enum: [instalasi, maintenance, kalibrasi, lainnya] }
 *               station_id: { type: integer, nullable: true }
 *               client_name: { type: string }
 *               location: { type: string }
 *               rab_date: { type: string, example: '2026-12-15' }
 *               notes: { type: string }
 *               overhead_percent: { type: number, default: 0 }
 *               discount_amount: { type: number, default: 0 }
 *               tax_percent: { type: number, default: 11 }
 *               rounding_unit: { type: integer, enum: [0, 1000, 10000, 100000, 1000000], default: 0 }
 *               location_count: { type: integer, default: 1 }
 *               company: { type: string, enum: [cmc, lbl], default: cmc }
 *               document_type: { type: string, enum: [rab, penawaran], default: rab }
 *               letter_no: { type: string, description: 'kosong = otomatis, mis. 001/SPH/LBL/XII/2026' }
 *               letter_subject: { type: string }
 *               recipient: { type: string, description: 'Kepada Yth (wajib untuk penawaran)' }
 *               letter_place: { type: string }
 *               letter_intro: { type: string }
 *               letter_terms: { type: string, description: 'satu catatan per baris' }
 *               report_id: { type: integer, nullable: true }
 *               ba_enabled: { type: boolean }
 *               ba_no: { type: string, description: 'kosong = otomatis' }
 *               ba_date: { type: string }
 *               ba_station_name: { type: string }
 *               ba_location: { type: string }
 *               ba_damages: { type: array, items: { type: object, properties: { equipment: { type: string }, tool_name: { type: string }, status: { type: string } } } }
 *               ba_chronology: { type: string }
 *               ba_impact: { type: string }
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [category, description, volume, unit, unit_price]
 *                   properties:
 *                     master_item_id: { type: integer, nullable: true }
 *                     section: { type: string }
 *                     category: { type: string, enum: [material, jasa, transport, lainnya] }
 *                     description: { type: string }
 *                     volume: { type: number }
 *                     unit: { type: string }
 *                     unit_price: { type: number }
 * /rab/{id}:
 *   get:
 *     summary: Detail RAB beserta items
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *   put:
 *     summary: Ubah RAB (hanya draft/ditolak; payload sama dengan create, items diganti seluruhnya)
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 *   delete:
 *     summary: Hapus RAB (hanya draft/ditolak)
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 * /rab/{id}/submit:
 *   post: { summary: Ajukan RAB draft, tags: [RAB], security: [{ bearerAuth: [] }] }
 * /rab/{id}/approve:
 *   post: { summary: Setujui RAB (Admin), tags: [RAB], security: [{ bearerAuth: [] }] }
 * /rab/{id}/reject:
 *   post: { summary: Tolak RAB dengan body { note } (Admin), tags: [RAB], security: [{ bearerAuth: [] }] }
 * /rab/{id}/duplicate:
 *   post: { summary: Salin RAB menjadi draft baru, tags: [RAB], security: [{ bearerAuth: [] }] }
 * /rab/{id}/print:
 *   get: { summary: Unduh PDF RAB, tags: [RAB], security: [{ bearerAuth: [] }] }
 */
router.get('/', JwtMiddleware('adm:eng'), (req, res) => RabCtl.list(req, res));
router.post('/', JwtMiddleware('adm:eng'), (req, res) => RabCtl.create(req, res));
router.get('/:id', JwtMiddleware('adm:eng'), (req, res) => RabCtl.detail(req, res));
router.put('/:id', JwtMiddleware('adm:eng'), (req, res) => RabCtl.update(req, res));
router.delete('/:id', JwtMiddleware('adm:eng'), (req, res) => RabCtl.delete(req, res));
router.post('/:id/submit', JwtMiddleware('adm:eng'), (req, res) => RabCtl.submit(req, res));
router.post('/:id/approve', JwtMiddleware('adm'), (req, res) => RabCtl.approve(req, res));
router.post('/:id/reject', JwtMiddleware('adm'), (req, res) => RabCtl.reject(req, res));
router.post('/:id/duplicate', JwtMiddleware('adm:eng'), (req, res) => RabCtl.duplicate(req, res));
router.get('/:id/print', JwtMiddleware('adm:eng'), (req, res) => RabCtl.print(req, res));

/**
 * @swagger
 * /rab/{id}/photos:
 *   post:
 *     summary: Unggah foto lampiran berita acara (multipart, field "file", opsional "caption"; JPG/PNG/WEBP maks 5 MB, maks 10 foto). Hanya draft/ditolak.
 *     tags: [RAB]
 *     security: [{ bearerAuth: [] }]
 * /rab/{id}/photos/{photoId}:
 *   get: { summary: Ambil gambar foto lampiran, tags: [RAB], security: [{ bearerAuth: [] }] }
 *   delete: { summary: Hapus foto lampiran (hanya draft/ditolak), tags: [RAB], security: [{ bearerAuth: [] }] }
 */
router.post('/:id/photos', JwtMiddleware('adm:eng'), (req, res) => RabCtl.uploadPhoto(req, res));
router.get('/:id/photos/:photoId', JwtMiddleware('adm:eng'), (req, res) => RabCtl.getPhoto(req, res));
router.delete('/:id/photos/:photoId', JwtMiddleware('adm:eng'), (req, res) => RabCtl.deletePhoto(req, res));

export = router;
