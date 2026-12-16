import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, Unique } from "typeorm";
import { Eleve } from "./Eleve";
import { Periode } from "./Periode";

/** Appréciation de l'enseignant sur un élève pour un trimestre (fiche de notes). */
@Entity("appreciations")
@Unique(["eleve", "periode"])
export class Appreciation {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => Eleve, { onDelete: "CASCADE", nullable: false })
  eleve!: Eleve;

  @ManyToOne(() => Periode, { onDelete: "CASCADE", nullable: false })
  periode!: Periode;

  @Column({ type: "varchar", length: 300 })
  texte!: string;
}
