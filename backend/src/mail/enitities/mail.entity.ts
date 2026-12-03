import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class mailEntity {
     @PrimaryGeneratedColumn('uuid')
     id!:string;

     @Column({nullable:false})
     email!:string

     @Column({ type: 'varchar', length: 60 })
     otp!:string;

     @Column({type:'timestamp'})
     expiresAt!:Date

     @Column({ type: 'int', default: 0 })
     attempts!:number;

     @CreateDateColumn()
     createAt!:Date
}