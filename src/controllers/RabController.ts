import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import puppeteer from 'puppeteer';
import { db, errorCodes, logger, sendResponseCustom, sendResponseError } from '../utils/util';
import { RabRepository } from '../repositories/RabRepository';
import { RabService } from '../services/RabService';
import { PDFDocument } from 'pdf-lib';
import { AssetLoader, renderBeritaAcara, renderOfferLetter, renderRabReport } from '../helpers/RabReportRenderer';
import { RabUser } from '../types/rab.types';

const rabService = new RabService(new RabRepository(db));

const VIEWS_DIR = path.join(__dirname, '../views');
const assetCache = new Map<string, string>();
const templateCache = new Map<string, string>();

/** Letterheads, signatures and stamps are embedded as data URIs so the PDF needs no network access. */
const loadAsset: AssetLoader = (file) => {
  if (!assetCache.has(file)) {
    const mime = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
    assetCache.set(file, `data:${mime};base64,${fs.readFileSync(path.join(VIEWS_DIR, 'rab-assets', file)).toString('base64')}`);
  }
  return assetCache.get(file) as string;
};

function loadTemplate(name: string): string {
  if (!templateCache.has(name)) {
    const file = path.join(VIEWS_DIR, name);
    if (!fs.existsSync(file)) throw new Error(`Template ${name} tidak ditemukan`);
    templateCache.set(name, fs.readFileSync(file, 'utf8'));
  }
  return templateCache.get(name) as string;
}

const currentUser = (req: Request): RabUser => {
  const user = (req as any).user || {};
  return { user_id: Number(user.user_id), role_id: String(user.role_id) };
};

const handleError = (res: Response, error: any) => {
  if (!errorCodes[error?.code]) logger.error(error);
  return sendResponseError(res, error);
};

class RabController {
  // ---------- master items ----------
  async listMasterItems(req: Request, res: Response) {
    try {
      const data = await rabService.listMasterItems(req.query);
      return sendResponseCustom(res, { data, total: data.length });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async createMasterItem(req: Request, res: Response) {
    try {
      const data = await rabService.createMasterItem(req.body);
      return sendResponseCustom(res, { message: 'Master item berhasil dibuat', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async updateMasterItem(req: Request, res: Response) {
    try {
      const data = await rabService.updateMasterItem(Number(req.params.id), req.body);
      return sendResponseCustom(res, { message: 'Master item berhasil diperbarui', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async deleteMasterItem(req: Request, res: Response) {
    try {
      const result = await rabService.deleteMasterItem(Number(req.params.id));
      const message = result === 'deleted'
        ? 'Master item berhasil dihapus'
        : 'Master item sudah dipakai di RAB, jadi dinonaktifkan (tidak dihapus)';
      return sendResponseCustom(res, { message, data: { result } });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  // ---------- RAB ----------
  async list(req: Request, res: Response) {
    try {
      const { data, total } = await rabService.listRabs(req.query, currentUser(req));
      return sendResponseCustom(res, { data, total });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async detail(req: Request, res: Response) {
    try {
      const data = await rabService.getRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async create(req: Request, res: Response) {
    try {
      const data = await rabService.createRab(req.body, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil dibuat', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async update(req: Request, res: Response) {
    try {
      const data = await rabService.updateRab(req.params.id, req.body, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil diperbarui', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async delete(req: Request, res: Response) {
    try {
      await rabService.deleteRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil dihapus' });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async submit(req: Request, res: Response) {
    try {
      const data = await rabService.submitRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil diajukan', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async approve(req: Request, res: Response) {
    try {
      const data = await rabService.approveRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil disetujui', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async reject(req: Request, res: Response) {
    try {
      const data = await rabService.rejectRab(req.params.id, req.body?.note, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB ditolak', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async duplicate(req: Request, res: Response) {
    try {
      const data = await rabService.duplicateRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil diduplikasi', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async print(req: Request, res: Response) {
    try {
      const rab: any = await rabService.getRab(req.params.id, currentUser(req));
      const documents: string[] = [];
      if (rab.ba_enabled) {
        const photos = await rabService.getPhotosWithData(rab.id);
        documents.push(renderBeritaAcara(loadTemplate('RAB_BA.html'), rab, photos, loadAsset));
      }
      documents.push(
        rab.document_type === 'penawaran'
          ? renderOfferLetter(loadTemplate('RAB_Offer.html'), rab, loadAsset)
          : renderRabReport(loadTemplate('RAB_Report.html'), rab, loadAsset),
      );

      const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
      let merged: PDFDocument;
      try {
        // Each document keeps its own page size (RAB: Legal, surat/BA: A4), then they are merged.
        merged = await PDFDocument.create();
        for (const html of documents) {
          const page = await browser.newPage();
          await page.setContent(html, { waitUntil: 'networkidle0' });
          const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
          await page.close();
          const part = await PDFDocument.load(pdf);
          const pages = await merged.copyPages(part, part.getPageIndices());
          pages.forEach((p) => merged.addPage(p));
        }
      } finally {
        await browser.close();
      }
      merged.setTitle(`${rab.document_type === 'penawaran' ? 'Surat Penawaran' : 'RAB'} ${rab.rab_no}`);
      const bytes = await merged.save();
      const prefix = rab.document_type === 'penawaran' ? 'Penawaran' : 'RAB';
      const filename = `${prefix}_${String(rab.rab_no).replace(/[^A-Za-z0-9]+/g, '-')}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
      return res.send(Buffer.from(bytes));
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  // ---------- foto lampiran BA ----------
  async uploadPhoto(req: Request, res: Response) {
    try {
      const files: any[] = Array.isArray((req as any).files) ? (req as any).files : [];
      const file = files.find((f) => f.fieldname === 'file') || (req as any).file;
      const data = await rabService.addPhoto(req.params.id, file, req.body?.caption, currentUser(req));
      return sendResponseCustom(res, { message: 'Foto berhasil diunggah', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async deletePhoto(req: Request, res: Response) {
    try {
      await rabService.deletePhoto(req.params.id, Number(req.params.photoId), currentUser(req));
      return sendResponseCustom(res, { message: 'Foto berhasil dihapus' });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async getPhoto(req: Request, res: Response) {
    try {
      const photo = await rabService.getPhoto(req.params.id, Number(req.params.photoId), currentUser(req));
      res.setHeader('Content-Type', photo.mime_type);
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.send(Buffer.from(photo.data));
    } catch (error: any) {
      return handleError(res, error);
    }
  }
}

export default new RabController();
